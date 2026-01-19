import { Pool } from "pg"
import { from as copyFrom } from "pg-copy-streams"
import fs from "node:fs"
import readline from "node:readline"
import path from "node:path"

// Configuração do Banco
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

// --- PARSER E CLEANERS ---
function parseCsvLine(line: string): string[] {
    const columns: string[] = [];
    let currentVal = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
            currentVal += char;
        } else if (char === ';' && !inQuotes) {
            columns.push(currentVal);
            currentVal = "";
        } else {
            currentVal += char;
        }
    }
    columns.push(currentVal);
    return columns;
}

function cleanValue(val: string | undefined): string {
    if (!val) return "\\N";
    // Remove aspas simples ou triplas das pontas
    const clean = val.replace(/^"+|"+$/g, "").trim();
    return clean === "" ? "\\N" : clean;
}

function validateInt(val: string): string {
    const cleaned = cleanValue(val);
    if (cleaned === "\\N") return "\\N";
    if (!/^-?\d+$/.test(cleaned)) return "\\N";
    return cleaned;
}

function validateText(val: string): string {
    let cleaned = cleanValue(val);
    if (cleaned === "\\N") return "\\N";
    cleaned = cleaned.replace(/""/g, "'").replace(/"/g, "'");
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
      FROM STDIN WITH (FORMAT CSV, DELIMITER "|", NULL "\\N", ENCODING "UTF8")
    `));

    const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
    const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

    let lineCount = 0;
    let successCount = 0;
    const globalIds = globalProcessedIds; 

    for await (const line of rl) {
        lineCount++;
        if (lineCount === 1 && line.includes("id_componente")) continue;

        const cols = parseCsvLine(line);
        if (cols.length < 5) continue; 

        const id = validateInt(cols[0]);
        if (id === "\\N") continue;
        
        if (globalIds.has(id)) continue; 
        globalIds.add(id);

        const row = [
            id,                         
            validateText(cols[1]),      
            validateText(cols[2]),      
            validateText(cols[3]),      
            validateText(cols[4]),      
            validateText(cols[5]),      
            validateInt(cols[6]),       
            validateInt(cols[7]),       
            validateInt(cols[8]),       
            validateInt(cols[9]),       
            validateInt(cols[10]),      
            validateInt(cols[11]),      
            validateInt(cols[12]),      
            validateText(cols[13]) === "true" ? "true" : "false", 
            validateInt(cols[14]),      
            validateText(cols[15]),     
            validateText(cols[16]),     
            validateText(cols[17]),     
            validateText(cols[18]),     
            validateText(cols[19]),     
            validateText(cols[20]),     
            validateText(cols[21]),     
            validateText(cols[22]),     
            validateText(cols[23]),     
            validateText(cols[24]),     
            validateInt(cols[25]),      
            validateInt(cols[26]),      
            validateText(cols[27]),     
            validateText(cols[28])      
        ];

        const canContinue = stream.write(row.join("|") + "\n");
        if (!canContinue) await new Promise(resolve => stream.once('drain', resolve));
        successCount++;
    }

    stream.end();
    console.log(`Status ${fileName}: ${successCount} inseridos.`);
  } catch (err) {
    console.error(`ERRO CRÍTICO em ${fileName}:`, err);
  } finally {
    client.release();
    console.timeEnd(`Importação: ${fileName}`)
  }
}

// --- IMPORTAÇÃO DE VÍNCULOS ---
async function importCurriculoManual(filePath: string) {
    const client = await pool.connect();
    const fileName = path.basename(filePath);
    try {
      console.time(`Importação Vínculos`)
      console.log(`\n>>> Iniciando Vínculos: ${fileName}`);
      const stream = client.query(copyFrom(`
        COPY componente_curriculo (id_curriculo, id_componente, semestre, obrigatorio)
        FROM STDIN WITH (FORMAT CSV, DELIMITER "|", NULL "\\N", ENCODING "UTF8")
      `));
      const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
      let lineCount = 0;
      let successCount = 0;
      for await (const line of rl) {
          lineCount++;
          if (lineCount === 1 && line.includes("id_curriculo")) continue;
          const cols = parseCsvLine(line);
          if (cols.length < 5) continue;
          
          const rawSem = validateInt(cols[3]);
          const sem = rawSem === "\\N" ? "\\N" : (parseInt(rawSem, 10) + 1);

          const row = [
              validateInt(cols[1]), 
              validateInt(cols[2]), 
              sem, 
              validateText(cols[4]).toUpperCase() === "OBRIGATÓRIO" ? "true" : "false"
          ];
          if (row[0] === "\\N" || row[1] === "\\N") continue;
          const canContinue = stream.write(row.join("|") + "\n");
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
  if (fs.existsSync(pathPresencialFixed)) await importComponentesManual(pathPresencialFixed, globalProcessedIds);
  if (fs.existsSync(pathSemi)) await importComponentesManual(pathSemi, globalProcessedIds);
  if (fs.existsSync(pathCurriculo)) await importCurriculoManual(pathCurriculo);

  console.log("\n=== FINALIZADO ===");
  await pool.end();
}

runFullImport();
