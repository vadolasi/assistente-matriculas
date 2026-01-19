import { Pool } from "pg"
import { from as copyFrom } from "pg-copy-streams"
import fs from "node:fs"
import readline from "node:readline"
import path from "node:path"

// Configuração do Banco
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

// --- NOVO PARSER INTELIGENTE ---
// Substitui o split(';') simples.
// Só quebra a coluna se o ; estiver FORA de aspas.
function parseCsvLine(line: string): string[] {
    const columns: string[] = [];
    let currentVal = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            inQuotes = !inQuotes;
            // Mantemos as aspas no valor para que o validateText/cleanValue
            // saiba lidar com elas depois, ou podemos incluí-las.
            currentVal += char;
        } else if (char === ';' && !inQuotes) {
            // Achou um separador REAL
            columns.push(currentVal);
            currentVal = "";
        } else {
            currentVal += char;
        }
    }
    // Adiciona a última coluna
    columns.push(currentVal);
    
    return columns;
}

// --- FUNÇÕES AUXILIARES DE LIMPEZA ---

function cleanValue(val: string | undefined): string {
    if (!val) return "\\N";
    // Remove aspas do início e fim APENAS se existirem
    const clean = val.replace(/^"|"$/g, "").trim();
    return clean === "" ? "\\N" : clean;
}

function validateInt(val: string): string {
    const cleaned = cleanValue(val);
    if (cleaned === "\\N") return "\\N";
    
    // Aceita apenas dígitos e sinal negativo
    if (!/^-?\d+$/.test(cleaned)) return "\\N";
    
    return cleaned;
}

function validateText(val: string): string {
    let cleaned = cleanValue(val);
    if (cleaned === "\\N") return "\\N";

    // 1. Substitui aspas duplas internas por simples (evita erro "missing data" no COPY)
    // Se o CSV usa "" para escapar aspas, transformamos em '
    cleaned = cleaned.replace(/""/g, "'").replace(/"/g, "'");

    // 2. Remove quebras de linha e pipes (|) que quebram o COPY
    cleaned = cleaned.replace(/[\n\r]+/g, " ").replace(/\|/g, "");

    return cleaned;
}

// --- IMPORTAÇÃO DE COMPONENTES ---
async function importComponentesManual(filePath: string, globalProcessedIds: Set<string>) {
  const client = await pool.connect();
  const fileName = path.basename(filePath);

  try {
    console.time(`Importação: ${fileName}`)
    console.log(`\n>>> Iniciando arquivo: ${fileName}`);

    const stream = client.query(copyFrom(`
      COPY componente (
        id_componente, tipo_componente, codigo, nivel, nome, unidade_responsavel,
        ch_teorico, ch_pratico, ch_estagio, ch_total, ch_dedicada_docente, ch_ead,
        cr_max_ead, permite_horario_flexivel, qtd_unidades, procedimentos_avaliacao,
        equivalencia, pre_requisito, co_requisito, ementa, bibliografia, objetivos,
        conteudo, competencias_habilidades, referencias, ano_programa, periodo_programa,
        modalidade, curso_componente
      )
      FROM STDIN
      WITH (FORMAT CSV, DELIMITER "|", NULL "\\N", ENCODING "UTF8")
    `));

    const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    let lineCount = 0;
    let successCount = 0;
    let duplicateCount = 0;

    for await (const line of rl) {
        lineCount++;

        if (lineCount === 1 && line.includes("id_componente")) continue;

        // --- MUDANÇA PRINCIPAL AQUI ---
        // Usamos o parser manual em vez de split(';')
        const cols = parseCsvLine(line);

        // Validação mínima
        if (cols.length < 5) continue; 

        const id = validateInt(cols[0]);
        
        if (id === "\\N") continue;
        
        if (globalProcessedIds.has(id)) {
            duplicateCount++;
            continue; 
        }
        
        globalProcessedIds.add(id);

        // Agora cols[] tem os índices corretos mesmo que haja ; no texto
        const row = [
            id,                         // 0
            validateText(cols[1]),      // tipo
            validateText(cols[2]),      // codigo
            validateText(cols[3]),      // nivel
            validateText(cols[4]),      // nome
            validateText(cols[5]),      // unidade
            validateInt(cols[6]),       // ch_teorico
            validateInt(cols[7]),       // ch_pratico
            validateInt(cols[8]),       // ch_estagio
            validateInt(cols[9]),       // ch_total
            validateInt(cols[10]),      // ch_dedicada
            validateInt(cols[11]),      // ch_ead
            validateInt(cols[12]),      // cr_max_ead
            validateText(cols[13]) === "true" ? "true" : "false", // flexivel
            validateInt(cols[14]),      // qtd_unidades
            validateText(cols[15]),     // avaliacao
            validateText(cols[16]),     // equivalencia
            validateText(cols[17]),     // pre
            validateText(cols[18]),     // co
            validateText(cols[19]),     // ementa 
            validateText(cols[20]),     // bibliografia
            validateText(cols[21]),     // objetivos
            validateText(cols[22]),     // conteudo (Agora seguro!)
            validateText(cols[23]),     // competencias
            validateText(cols[24]),     // referencias
            validateInt(cols[25]),      // ano
            validateInt(cols[26]),      // periodo
            validateText(cols[27]),     // modalidade
            validateText(cols[28])      // curso_componente
        ];

        const copyLine = row.join("|") + "\n";

        const canContinue = stream.write(copyLine);
        if (!canContinue) {
            await new Promise(resolve => stream.once('drain', resolve));
        }
        
        successCount++;
    }

    stream.end();
    console.log(`Status ${fileName}: ${successCount} inseridos, ${duplicateCount} duplicatas.`);

  } catch (err) {
    console.error(`ERRO CRÍTICO em ${fileName}:`, err);
    throw err;
  } finally {
    client.release();
    console.timeEnd(`Importação: ${fileName}`)
  }
}

// --- IMPORTAÇÃO DE VÍNCULOS ---
async function importCurriculoManual(filePath: string, globalProcessedIds: Set<string>) {
    const client = await pool.connect();
    const fileName = path.basename(filePath);
  
    try {
      console.time(`Importação Vínculos`)
      console.log(`\n>>> Iniciando Vínculos: ${fileName}`);
  
      const stream = client.query(copyFrom(`
        COPY componente_curriculo (
          id_curriculo, id_componente, semestre, obrigatorio
        )
        FROM STDIN
        WITH (FORMAT CSV, DELIMITER "|", NULL "\\N", ENCODING "UTF8")
      `));
  
      const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
      let lineCount = 0;
      let successCount = 0;
  
      for await (const line of rl) {
          lineCount++;
          if (lineCount === 1 && line.includes("id_curriculo")) continue;
  
          // Vínculos geralmente não têm texto longo com ; , mas usamos o parser por segurança
          const cols = parseCsvLine(line);
          if (cols.length < 5) continue;

          const idComponente = validateInt(cols[2]);

          if (!globalProcessedIds.has(idComponente)) {
              // Componente não importado, pula esse vínculo
              continue;
          }
  
          const row = [
              validateInt(cols[1]), 
              idComponente, 
              validateInt(cols[3]) + 1, 
              validateText(cols[4]).toUpperCase() === "OBRIGATÓRIO" ? "true" : "false"
          ];

          if (row[0] === "\\N" || row[1] === "\\N") continue;
  
          const copyLine = row.join("|") + "\n";
          
          const canContinue = stream.write(copyLine);
          if (!canContinue) await new Promise(resolve => stream.once('drain', resolve));
          
          successCount++;
      }
  
      stream.end();
      console.log(`Status Vínculos: ${successCount} inseridos.`);
  
    } catch (err) {
      console.error(`ERRO CRÍTICO em Vínculos:`, err);
    } finally {
      client.release();
      console.timeEnd(`Importação Vínculos`)
    }
  }

async function runFullImport() {
  const globalProcessedIds = new Set<string>();

  const pathEad = path.join(import.meta.dirname, "componentes-curriculares-ead.csv");
  const pathPresencialFixed = path.join(import.meta.dirname, "componentes-curriculares-presenciais-FIXED.csv");
  const pathSemi = path.join(import.meta.dirname, "componentes-curriculares-semi-presenciais.csv");
  const pathCurriculo = path.join(import.meta.dirname, "curriculo-componente-graduacao.csv");

  console.log("=== INICIANDO IMPORTAÇÃO UNIFICADA ===");

  if (fs.existsSync(pathEad)) await importComponentesManual(pathEad, globalProcessedIds);
  
  if (fs.existsSync(pathPresencialFixed)) {
      await importComponentesManual(pathPresencialFixed, globalProcessedIds);
  } else {
      console.error("[ERRO] Arquivo FIXED não encontrado! Rode o fix-csv.ts.");
  }

  if (fs.existsSync(pathSemi)) await importComponentesManual(pathSemi, globalProcessedIds);
  if (fs.existsSync(pathCurriculo)) await importCurriculoManual(pathCurriculo, globalProcessedIds);

  console.log("\n=== FINALIZADO ===");
  await pool.end();
}

runFullImport();
