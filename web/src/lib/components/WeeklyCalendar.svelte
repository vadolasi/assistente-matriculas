<script lang="ts">
	import type { TurmaWithNormalizedSchedule } from "$lib/types";

	interface Props {
		turmasSelecionadas: TurmaWithNormalizedSchedule[];
		turmaEmHover: TurmaWithNormalizedSchedule | null;
	}

	let { turmasSelecionadas, turmaEmHover }: Props = $props();

	// Configurações
	const dias = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
	const horasStart = 7;
	const horasEnd = 23; 
	const totalMinutos = (horasEnd - horasStart) * 60;

	// Estado
	let viewDateStr = $state("2026-03-10");
	let viewDate = $derived(new Date(viewDateStr + "T12:00:00"));

	// Formatação
	const df = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

	function getStyle(horaInicio: string, horaFim: string) {
		const [hI, mI] = horaInicio.split(':').map(Number);
		const [hF, mF] = horaFim.split(':').map(Number);
		const startMin = (hI - horasStart) * 60 + mI;
		const duration = ((hF - horasStart) * 60 + mF) - startMin;
		return `top: ${(startMin / totalMinutos) * 100}%; height: ${(duration / totalMinutos) * 100}%; left: 2px; right: 2px; position: absolute;`;
	}

	function isAtivoNaData(vigenciaInicio: Date | string, vigenciaFim: Date | string, data: Date) {
		const inicio = new Date(vigenciaInicio);
		const fim = new Date(vigenciaFim);
		const d = new Date(data);
		d.setHours(0, 0, 0, 0);
		inicio.setHours(0, 0, 0, 0);
		fim.setHours(0, 0, 0, 0);
		return d >= inicio && d <= fim;
	}

	// Lógica para detectar variações de horário automaticamente
	let variacoes = $derived.by(() => {
		const dates = new Set<number>();
		const all = [...turmasSelecionadas];
		if (turmaEmHover) all.push(turmaEmHover);

		if (all.length === 0) return [];

		all.forEach(t => {
			t.horarios.forEach(h => {
				const s = new Date(h.vigenciaInicio); s.setHours(0,0,0,0);
				const f = new Date(h.vigenciaFim); f.setHours(0,0,0,0);
				dates.add(s.getTime());
				// dates.add(f.getTime()); // Removido: não precisamos quebrar no dia final, apenas no dia seguinte
				// Adiciona o dia seguinte ao fim para marcar uma nova fronteira
				const afterF = new Date(f); afterF.setDate(afterF.getDate() + 1);
				dates.add(afterF.getTime());
			});
		});

		const sorted = Array.from(dates).sort((a, b) => a - b);
		const periods: { start: Date, end: Date, testDate: Date }[] = [];

		for (let i = 0; i < sorted.length - 1; i++) {
			const start = new Date(sorted[i]);
			const end = new Date(sorted[i+1] - 86400000); // Dia anterior à próxima fronteira
			if (end < start) continue;

			const testDate = new Date(start.getTime() + (end.getTime() - start.getTime()) / 2);
			const hasAny = all.some(t => t.horarios.some(h => isAtivoNaData(h.vigenciaInicio, h.vigenciaFim, testDate)));
			
			if (hasAny) {
				periods.push({ start, end, testDate });
			}
		}

		return periods;
	});

	// Ao mudar as variações, se a data atual não estiver em nenhuma, seleciona a primeira
	$effect(() => {
		if (variacoes.length > 0) {
			const active = variacoes.some(v => isAtivoNaData(v.start, v.end, viewDate));
			if (!active) {
				viewDateStr = variacoes[0].testDate.toISOString().split('T')[0];
			}
		}
	});
</script>

<div class="card bg-base-100 shadow-xl h-full border border-base-300 flex flex-col">
	<div class="p-4 border-b border-base-200 bg-base-100 rounded-t-xl z-10 space-y-3">
		<div class="flex justify-between items-center">
			<h2 class="card-title text-sm">Simulação Semanal</h2>
			<div class="badge badge-outline text-[10px]">{variacoes.length} variações detectadas</div>
		</div>

		{#if variacoes.length > 1}
			<div class="flex flex-wrap gap-1">
				{#each variacoes as v}
					{@const isActive = isAtivoNaData(v.start, v.end, viewDate)}
					<button 
						class="btn btn-xs {isActive ? 'btn-primary' : 'btn-ghost bg-base-200 hover:bg-base-300'}"
						onclick={() => viewDateStr = v.testDate.toISOString().split('T')[0]}
					>
						{df.format(v.start)} — {df.format(v.end)}
					</button>
				{/each}
			</div>
		{:else if variacoes.length === 1}
			<div class="text-[10px] opacity-60">
				Período único: {df.format(variacoes[0].start)} a {df.format(variacoes[0].end)}
			</div>
		{/if}
	</div>

	<div class="card-body p-2 overflow-auto flex-1 min-h-[500px]">
		<!-- Header Dias -->
		<div class="grid grid-cols-6 gap-0 mb-1 text-center text-xs font-bold opacity-70 border-b border-base-200 pb-2">
			{#each dias as dia}
				<div>{dia}</div>
			{/each}
		</div>

		<!-- Grid Calendario -->
		<div class="relative h-[600px] bg-base-200/30 rounded-box w-full grid grid-cols-6 border border-base-300">
			
			<!-- Linhas de Horário -->
			{#each Array(horasEnd - horasStart) as _, i}
				<div class="col-span-6 absolute w-full border-b border-base-300/50 text-[10px] text-base-content/30 pl-1 pointer-events-none" 
					 style="top: {(i / (horasEnd - horasStart)) * 100}%">
					{horasStart + i}:00
				</div>
			{/each}

			<!-- Colunas dos Dias -->
			{#each dias as _, colIndex}
				{@const diaSemana = colIndex + 2}
				<div class="relative h-full border-r border-base-300/20 last:border-r-0">
					<!-- Turmas Selecionadas -->
					{#each turmasSelecionadas as turma}
						{@const isBeingReplaced = turmaEmHover && 
												  turmaEmHover['id-componente'] === turma['id-componente'] && 
												  turmaEmHover['id-turma'] !== turma['id-turma']}
						
						{#each turma.horarios as horario}
							{#if horario.diasSemana.includes(diaSemana) && isAtivoNaData(horario.vigenciaInicio, horario.vigenciaFim, viewDate)}
								<div class="rounded p-1 z-10 overflow-hidden leading-tight border shadow-sm transition-all"
									 class:opacity-20={isBeingReplaced}
									 class:grayscale={isBeingReplaced}
									 class:bg-primary={!isBeingReplaced}
									 class:text-primary-content={!isBeingReplaced}
									 class:border-primary={!isBeingReplaced}
									 class:bg-base-300={isBeingReplaced}
									 class:text-base-content={isBeingReplaced}
									 style={getStyle(horario.horaInicio, horario.horaFim)}>
									
									<div class="font-bold text-[9px] truncate">{turma["codigo-componente"]}</div>
									{#if isBeingReplaced}
										<div class="text-[8px] font-black text-error uppercase mt-1">Sairá</div>
									{/if}
								</div>
							{/if}
						{/each}
					{/each}

					<!-- Turma em Hover (Preview) -->
					{#if turmaEmHover}
						{@const isAlreadySelected = turmasSelecionadas.some(t => t['id-turma'] === turmaEmHover['id-turma'])}
						{#if !isAlreadySelected}
							{#each turmaEmHover.horarios as horario}
								{#if horario.diasSemana.includes(diaSemana) && isAtivoNaData(horario.vigenciaInicio, horario.vigenciaFim, viewDate)}
									<div class="bg-secondary/90 border-2 border-dashed border-secondary text-secondary-content text-[10px] p-1 rounded z-20 pointer-events-none flex flex-col items-center justify-center font-bold shadow-xl animate-pulse"
										 style={getStyle(horario.horaInicio, horario.horaFim)}>
										<span class="truncate w-full text-center">{turmaEmHover["codigo-componente"]}</span>
										<span class="text-[7px] uppercase tracking-tighter opacity-80">Preview</span>
									</div>
								{/if}
							{/each}
						{/if}
					{/if}
				</div>
			{/each}
		</div>
	</div>
</div>
