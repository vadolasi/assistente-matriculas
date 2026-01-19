import type { TurmaWithNormalizedSchedule } from "$lib/types";

// Converte "07:00" para minutos (420)
function timeToMin(time: string): number {
	const [h, m] = time.split(':').map(Number);
	return h * 60 + m;
}

export function verificarConflito(
	turmaA: TurmaWithNormalizedSchedule,
	listaTurmasSelecionadas: TurmaWithNormalizedSchedule[]
): { temConflito: boolean; conflitaCom?: string } {
	for (const selecionada of listaTurmasSelecionadas) {
		// Ignora se for a mesma turma (comparação por ID)
		if (turmaA['id-turma'] === selecionada['id-turma']) continue;
		
		// Ignora se for do mesmo componente (já tratado pela lógica de seleção única)
		if (turmaA['id-componente'] === selecionada['id-componente']) continue;

		if (!turmaA.horarios || !Array.isArray(turmaA.horarios)) continue;
		if (!selecionada.horarios || !Array.isArray(selecionada.horarios)) continue;

		for (const hA of turmaA.horarios) {
			for (const hS of selecionada.horarios) {
				// 1. Verifica intersecção de datas de vigência (Módulo 1 vs Módulo 2 não conflitam)
				const vigenciaOverlap =
					hA.vigenciaInicio <= hS.vigenciaFim && hA.vigenciaFim >= hS.vigenciaInicio;

				if (!vigenciaOverlap) continue;

				// 2. Verifica Dias da Semana
				const diaComum = hA.diasSemana.some((dia) => hS.diasSemana.includes(dia));
				if (!diaComum) continue;

				// 3. Verifica Horas
				const startA = timeToMin(hA.horaInicio);
				const endA = timeToMin(hA.horaFim);
				const startS = timeToMin(hS.horaInicio);
				const endS = timeToMin(hS.horaFim);

				if (startA < endS && endA > startS) {
					return { temConflito: true, conflitaCom: selecionada['codigo-turma'] }; // Retorna quem causou
				}
			}
		}
	}
	return { temConflito: false };
}
