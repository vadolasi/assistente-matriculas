import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

async function fixCsv() {
  const inputFile = path.join(import.meta.dirname, "componentes-curriculares-presenciais.csv");
  const outputFile = path.join(import.meta.dirname, "componentes-curriculares-presenciais-FIXED.csv");

  console.log(`Lendo: ${inputFile}`);
  
  const fileStream = fs.createReadStream(inputFile, { encoding: 'utf8' });
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const outputStream = fs.createWriteStream(outputFile);

  let currentBuffer = "";
  let linesProcessed = 0;
  let linesSaved = 0;

  // Função auxiliar para processar o buffer acumulado
  const processBuffer = (buffer: string) => {
    // Remove quebras de linha que existiam DENTRO do registro
    const cleanLine = buffer.replace(/[\r\n]+/g, " ");
    
    // Tenta dividir respeitando aspas (Regex complexo para CSV)
    // Isso evita separar ; que estejam dentro de textos
    // Se o regex falhar (muito lento ou erro), fazemos split simples
    let parts: string[] = [];
    try {
        // Separa por ; apenas se seguido por um número par de aspas (fim do campo)
        parts = cleanLine.split(/;(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    } catch {
        parts = cleanLine.split(";");
    }

    // Se o split inteligente falhar em detectar colunas, fallback para split simples
    if (parts.length < 5) parts = cleanLine.split(";");

    // --- VALIDAÇÕES ---

    // 1. Tamanho mínimo crítico
    if (parts.length < 25) {
        // console.warn(`[SKIP] Linha incompleta (Cols: ${parts.length}): ${cleanLine.substring(0, 50)}...`);
        return;
    }

    // 2. Verifica se a coluna ANO (25) ou PERIODO (26) ou MODALIDADE (27) contém "Presencial"
    // O erro original era "Presencial" na coluna de inteiro.
    const anoIndex = 25;
    
    // As vezes o split gera aspas extras, vamos limpar
    const cleanVal = (val: string) => val ? val.replace(/"/g, "").trim() : "";
    
    const anoVal = cleanVal(parts[anoIndex]);
    
    // Se "Presencial" estiver no ANO, a linha está deslocada.
    if (anoVal === "Presencial" || anoVal === "Semi-Presencial" || anoVal === "A Distância") {
        console.warn(`[CORRUPÇÃO] Modalidade encontrada na coluna de Ano. ID: ${parts[0]}`);
        return; 
    }

    // 3. Validação Numérica do Ano (Opcional, mas seguro)
    // Se o ano não for número e não for vazio, algo está errado
    if (anoVal !== "" && !/^\d+$/.test(anoVal) && anoVal !== "\\N") {
        // console.warn(`[SKIP] Ano inválido (${anoVal}) no ID: ${parts[0]}`);
        return;
    }

    // Se passou, escreve no arquivo novo
    outputStream.write(cleanLine + "\n");
    linesSaved++;
  };

  for await (const line of rl) {
    linesProcessed++;

    // Verifica se é o início de um novo registro
    // Padrão: Começa com aspas, seguido de números, seguido de aspas e ponto e virgula. Ex: "12345";
    const isStartOfRecord = /^"\d+";/.test(line);
    const isHeader = /^"id_componente";/.test(line);

    if (isHeader) {
        outputStream.write(line + "\n");
        continue;
    }

    if (isStartOfRecord) {
        // Se já tínhamos algo no buffer, processamos ele antes de começar o novo
        if (currentBuffer) {
            processBuffer(currentBuffer);
        }
        // Inicia novo buffer com a linha atual
        currentBuffer = line;
    } else {
        // Se não é início de registro, é continuação da linha anterior (quebra de linha no texto)
        // Adicionamos um espaço para não grudar palavras
        currentBuffer += " " + line;
    }
  }

  // Processa o último registro que sobrou no buffer
  if (currentBuffer) {
      processBuffer(currentBuffer);
  }

  outputStream.end();
  console.log(`\nProcessamento finalizado.`);
  console.log(`Linhas lidas (brutas): ${linesProcessed}`);
  console.log(`Registros salvos: ${linesSaved}`);
  console.log(`Arquivo corrigido: ${outputFile}`);
}

fixCsv();
