<script lang="ts">
	import WeeklyCalendar from '$lib/components/WeeklyCalendar.svelte';
	import { verificarConflito } from '$lib/logic/conflic';
	import type { TurmaWithNormalizedSchedule } from '$lib/types';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props()

	// STATE
	let selecionadas = $state<TurmaWithNormalizedSchedule[]>([]);
	let hoverTurma = $state<TurmaWithNormalizedSchedule | null>(null);
	let isAiLoading = $state(false);

	// DERIVED
	let totalHoras = $derived(
		selecionadas.reduce((acc, t) => {
			// Achar componente pai para pegar CH (simplificado aqui)
			const parent = data.disciplinas.find(d => d.componente.idComponente === t['id-componente']);
			return acc + (parent?.componente.chTotal || 0);
		}, 0)
	);

	// ACTIONS
	function toggleTurma(turma: TurmaWithNormalizedSchedule, group: typeof data.disciplinas[number]) {
		const index = selecionadas.findIndex((t) => t['id-turma'] === turma['id-turma']);
		
		// Se já está selecionada, remove
		if (index >= 0) {
			selecionadas.splice(index, 1);
			return;
		}

		// Remove outras turmas do mesmo componente (só pode fazer Turma 01 OU Turma 02)
		const cleanSelection = selecionadas.filter(
			(t) => t['id-componente'] !== turma['id-componente']
		);

		// Adiciona a nova
		selecionadas = [...cleanSelection, turma];
	}

	function handleAiSuggest() {
		isAiLoading = true;
		setTimeout(() => {
			// Mock: IA escolhe a primeira turma de cada matéria
			selecionadas = data.disciplinas.map(d => d.turmas[0]).filter(Boolean);
			isAiLoading = false;
		}, 1500);
	}
</script>

<div class="min-h-screen bg-base-200 p-4 font-sans">
	
	<div role="alert" class="alert alert-warning mb-6 shadow-sm text-sm">
		<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
		<span>Atenção: Não há garantia de sincronia em tempo real com o SIGAA. Utilize para planejamento, mas não esqueça de realizar a matrícula no sistema oficial.</span>
	</div>

	<div class="flex flex-col lg:flex-row gap-6">
		
		<div class="flex-1 space-y-4">
			<div class="flex justify-between items-center">
				<h1 class="text-2xl font-bold text-base-content">Planejamento 2026.1</h1>
				<button 
					class="btn btn-sm btn-secondary gap-2" 
					onclick={handleAiSuggest}
					disabled={isAiLoading}
				>
					{#if isAiLoading}
						<span class="loading loading-spinner loading-xs"></span>
					{:else}
						✨ Sugestão IA
					{/if}
				</button>
			</div>

			<div class="space-y-2">
				{#each data.disciplinas as grupo}
					<div class="collapse collapse-arrow bg-base-100 border border-base-300 rounded-box">
						<input type="checkbox" /> 
						<div class="collapse-title font-medium flex justify-between items-center pr-12">
							<span class="flex flex-col">
								<span class="text-xs opacity-50">{grupo.componente.codigo}</span>
								{grupo.componente.nome}
							</span>
							{#if selecionadas.some(s => s['id-componente'] === grupo.componente.idComponente)}
								<div class="badge badge-success badge-xs">Selecionada</div>
							{/if}
						</div>
						
						<div class="collapse-content">
							<div class="divider my-0"></div>
							<ul class="space-y-2 mt-2">
								{#each grupo.turmas as turma}
									{@const conflito = verificarConflito(turma, selecionadas)}
									{@const isSelected = selecionadas.some(s => s['id-turma'] === turma['id-turma'])}
									
									<button 
										type="button"
										class="w-full text-left p-3 rounded-lg border transition-all cursor-pointer flex justify-between items-center hover:bg-base-200"
										class:bg-primary-content={isSelected}
										class:border-primary={isSelected}
										class:border-base-200={!isSelected}
										class:opacity-50={conflito.temConflito && !isSelected}
										onmouseenter={() => hoverTurma = turma}
										onmouseleave={() => hoverTurma = null}
										onclick={() => toggleTurma(turma, grupo)}
									>
										<div>
											<div class="font-bold text-sm">Turma {turma['codigo-turma']}</div>
											<div class="text-xs opacity-70">Prof. A definir</div>
											{#if conflito.temConflito && !isSelected}
												<div class="text-xs text-error font-bold mt-1">
													⚠️ Choque com {conflito.conflitaCom}
												</div>
											{/if}
										</div>
										{#if isSelected}
											<input type="checkbox" checked class="checkbox checkbox-primary checkbox-sm" />
										{:else}
											<input type="checkbox" disabled={conflito.temConflito} class="checkbox checkbox-sm" />
										{/if}
									</button>
								{/each}
							</ul>
						</div>
					</div>
				{/each}
			</div>
		</div>

		<div class="lg:w-[450px] shrink-0">
			<div class="sticky top-4 space-y-4">
				<WeeklyCalendar 
					turmasSelecionadas={selecionadas} 
					turmaEmHover={hoverTurma} 
				/>
				
				<div class="stats shadow w-full bg-base-100 border border-base-300">
					<div class="stat place-items-center">
						<div class="stat-title">Carga Horária</div>
						<div class="stat-value text-primary">{totalHoras}h</div>
						<div class="stat-desc">Semanal estimada</div>
					</div>
					
					<div class="stat place-items-center">
						<div class="stat-title">Matérias</div>
						<div class="stat-value">{selecionadas.length}</div>
					</div>
				</div>
			</div>
		</div>

	</div>
</div>
