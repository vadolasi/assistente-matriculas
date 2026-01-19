<script lang="ts">
	import WeeklyCalendar from '$lib/components/WeeklyCalendar.svelte';
	import { verificarConflito } from '$lib/logic/conflic';
	import { formatRequirements } from '$lib/logic/formatRequirements';
	import { parseRequisitos, type NoExpressao } from '$lib/logic/requirementsParser';
	import type { TurmaWithNormalizedSchedule } from '$lib/types';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props()

	// STATE
	let selecionadas = $state<TurmaWithNormalizedSchedule[]>([]);
	let hoverTurma = $state<TurmaWithNormalizedSchedule | null>(null);
	let isAiLoading = $state(false);
	let searchTerm = $state("");
	let filterType = $state<"all" | "curriculum" | "equivalents">("curriculum");

	// HELPERS
	const isMateriaDone = (code: string) => data.historico.includes(code);
	const isMateriaEnrolled = (code: string) => data.matriculas?.includes(code);

	function checkCodeSatisfied(code: string, visited = new Set<string>()): boolean {
		if (visited.has(code)) return false; 
		visited.add(code);

		if (isMateriaDone(code)) return true;

		const details = data.detalhes?.[code];
		if (details && details.equivalencia) {
			const node = parseRequisitos(details.equivalencia);
			if (checkNodeSatisfied(node, visited)) return true;
		}
		
		return false;
	}

	function checkNodeSatisfied(node: NoExpressao | null, visited: Set<string>): boolean {
		if (!node) return false;
		if (node.tipo === "materia") return checkCodeSatisfied(node.codigo, visited);
		if (node.operador === "E") return node.itens.every(n => checkNodeSatisfied(n, visited));
		if (node.operador === "OU") return node.itens.some(n => checkNodeSatisfied(n, visited));
		return false;
	}

	function checkReqsMet(node: NoExpressao | null): boolean {
		if (!node) return true;
		
		const check = (n: NoExpressao): boolean => {
			if (n.tipo === "materia") {
				if (checkCodeSatisfied(n.codigo)) return true;
				if (selecionadas.some(s => s.codigoComponente === n.codigo)) return true;
				if (isMateriaEnrolled(n.codigo)) return true;
				return false;
			}
			if (n.operador === "E") return n.itens.every(check);
			if (n.operador === "OU") return n.itens.some(check);
			return false;
		};

		return check(node);
	}

	// DERIVED: Map of Equivalent Code -> Parent Info (code + name)
	let equivalentParents = $derived.by(() => {
		const map = new Map<string, { code: string, nome: string }>();
		const traverse = (n: NoExpressao, parent: { code: string, nome: string }) => {
			if (n.tipo === 'materia') map.set(n.codigo, parent);
			else n.itens.forEach(i => traverse(i, parent));
		};

		data.disciplinas.forEach(d => {
			if (d.equivalencias) traverse(d.equivalencias, { code: d.componente.codigo, nome: d.componente.nome });
		});
		return map;
	});

	// DERIVED LIST
	let allSubjects = $derived.by(() => {
		const list = [...data.disciplinas.map(d => ({ ...d, type: 'curriculum' as const, parentInfo: undefined }))];
		
		const equivalentsRows = [];
		if (data.turmasEquivalentes) {
			for (const [code, turmas] of Object.entries(data.turmasEquivalentes)) {
				if (list.some(d => d.componente.codigo === code)) continue;

				const details = data.detalhes?.[code];
				if (details) {
					equivalentsRows.push({
						componente: details,
						semestre: 99, 
						obrigatorio: false,
						requisitos: parseRequisitos(details.preRequisito || ""), 
						equivalencias: parseRequisitos(details.equivalencia || ""),
						turmas: turmas as TurmaWithNormalizedSchedule[],
						type: 'equivalent' as const,
						parentInfo: equivalentParents.get(code)
					});
				}
			}
		}

		return [...list, ...equivalentsRows];
	});

	let sortedDisciplinas = $derived(
		allSubjects
			.filter(d => d.turmas.length > 0)
			.filter(d => {
				if (filterType === 'curriculum' && d.type !== 'curriculum') return false;
				if (filterType === 'equivalents' && d.type !== 'equivalent') return false;

				if (!searchTerm) return true;
				const term = searchTerm.toLowerCase();
				return d.componente.nome.toLowerCase().includes(term) || 
					   d.componente.codigo.toLowerCase().includes(term);
			})
			.sort((a, b) => {
				const doneA = isMateriaDone(a.componente.codigo) || checkCodeSatisfied(a.componente.codigo);
				const doneB = isMateriaDone(b.componente.codigo) || checkCodeSatisfied(b.componente.codigo);
				
				const enrolledA = isMateriaEnrolled(a.componente.codigo);
				const enrolledB = isMateriaEnrolled(b.componente.codigo);

				const reqsA = checkReqsMet(a.requisitos);
				const reqsB = checkReqsMet(b.requisitos);

				// Sistema de Ranking para Grupos
				const getRank = (done: boolean, enrolled: boolean, reqs: boolean, mandatory: boolean) => {
					if (done) return 4;      // Fim da lista
					if (enrolled) return 3;  // Acima das concluídas
					if (!reqs) return 2;     // Bloqueadas ficam no meio
					return mandatory ? 0 : 1; // Disponíveis: Obrigatórias (0) > Optativas (1)
				};

				const rankA = getRank(doneA, enrolledA, reqsA, a.obrigatorio);
				const rankB = getRank(doneB, enrolledB, reqsB, b.obrigatorio);

				if (rankA !== rankB) return rankA - rankB;

				// Critérios de desempate dentro do mesmo grupo
				if (a.semestre !== b.semestre) return a.semestre - b.semestre;
				return a.componente.nome.localeCompare(b.componente.nome);
			})
	);

	let totalHoras = $derived(
		selecionadas.reduce((acc, t) => {
			const parent = data.disciplinas.find(d => d.componente.idComponente === t.idComponente);
			const ch = parent?.componente.chTotal || data.detalhes?.[t.codigoComponente]?.chTotal || 0;
			return acc + ch;
		}, 0)
	);

	function toggleTurma(turma: TurmaWithNormalizedSchedule, group: any) {
		const index = selecionadas.findIndex((t) => t.idTurma === turma.idTurma);
		if (index >= 0) {
			selecionadas.splice(index, 1);
			return;
		}
		const clean = selecionadas.filter(t => t.idComponente !== turma.idComponente);
		selecionadas = [...clean, turma];
	}

	function handleAiSuggest() {
		isAiLoading = true;
		setTimeout(() => {
			selecionadas = data.disciplinas.map(d => d.turmas[0]).filter(Boolean);
			isAiLoading = false;
		}, 1500);
	}
</script>

<div class="min-h-screen bg-base-200 p-4 font-sans text-base-content">
	
	<div class="flex flex-col lg:flex-row gap-6">
		
		<div class="flex-1 space-y-4">
			<div class="flex flex-col gap-3">
				<div class="flex justify-between items-center">
					<h1 class="text-2xl font-bold">Planejamento 2026.1</h1>
					<button 
						class="btn btn-sm btn-ghost gap-2 border border-base-300" 
						onclick={handleAiSuggest}
						disabled={isAiLoading}
					>
						{#if isAiLoading}
							<span class="loading loading-spinner loading-xs"></span>
						{:else}
							✨ IA
						{/if}
					</button>
				</div>

				<div class="flex flex-col md:flex-row gap-2">
					<label class="input input-bordered flex items-center gap-2 flex-1 input-sm">
						<input type="text" class="grow" placeholder="Buscar por nome ou código..." bind:value={searchTerm} />
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-4 h-4 opacity-70"><path fill-rule="evenodd" d="M9.965 11.026a5 5 0 1 1 1.06-1.06l2.755 2.754a.75.75 0 1 1-1.06 1.06l-2.755-2.754ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" clip-rule="evenodd" /></svg>
					</label>
					<select class="select select-bordered select-sm min-w-[200px]" bind:value={filterType}>
						<option value="all">Todas as Matérias</option>
						<option value="curriculum">Estrutura Curricular</option>
						<option value="equivalents">Equivalentes</option>
					</select>
				</div>
			</div>

			<div class="space-y-2">
				{#each sortedDisciplinas as grupo}
					{@const isDone = isMateriaDone(grupo.componente.codigo) || checkCodeSatisfied(grupo.componente.codigo)}
					{@const isEnrolled = isMateriaEnrolled(grupo.componente.codigo)}
					{@const reqsMet = checkReqsMet(grupo.requisitos)}
					
					<div class="collapse collapse-arrow bg-base-100 border border-base-300 rounded-box transition-all"
						 class:opacity-60={isDone || !reqsMet}
						 class:border-info={isEnrolled}
						 class:bg-base-200={isDone}
						 class:shadow-inner={isDone}>
						<input type="checkbox" /> 
						
						<div class="collapse-title py-3 min-h-0 flex flex-col md:flex-row md:justify-between md:items-center pr-12 gap-2">
							<div class="flex flex-col overflow-hidden">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="text-[10px] font-mono opacity-60 bg-base-200 px-1.5 py-0.5 rounded uppercase">
										{grupo.componente.codigo}
									</span>
									{#if grupo.type === 'curriculum' && grupo.obrigatorio}
										<span class="text-[10px] font-black text-primary bg-primary/10 px-1.5 py-0.5 rounded">
											SEMESTRE {grupo.semestre}
										</span>
									{/if}
									{#if grupo.type === 'equivalent' && grupo.parentInfo}
										<span class="text-[10px] font-bold text-secondary-content bg-secondary px-1.5 py-0.5 rounded truncate max-w-[250px]" title="Substitui {grupo.parentInfo.nome}">
											SUBSTITUI: {grupo.parentInfo.nome}
										</span>
									{/if}
								</div>
								<h2 class="font-bold text-sm md:text-base leading-tight mt-1">{grupo.componente.nome}</h2>
							</div>

							<div class="flex gap-2 items-center shrink-0">
								{#if isDone}
									<div class="badge badge-success badge-outline badge-xs font-bold px-2 py-2">CONCLUÍDA</div>
								{:else if isEnrolled}
									<div class="badge badge-info badge-xs font-bold px-2 py-2">CURSANDO</div>
								{:else if !reqsMet}
									<div class="badge badge-warning badge-xs font-bold px-2 py-2">BLOQUEADA</div>
								{/if}
								
								{#if selecionadas.some(s => s.idComponente === grupo.componente.idComponente)}
									<div class="badge badge-success badge-xs font-bold px-2 py-2 shadow-sm">SELECIONADA</div>
								{/if}
							</div>
						</div>
						
						<div class="collapse-content">
							{#if grupo.requisitos || grupo.equivalencias}
								<details class="text-xs mb-4 border border-base-300 rounded p-3 bg-base-50/50">
									<summary class="cursor-pointer font-bold opacity-70 hover:opacity-100 transition-opacity">Detalhes de Requisitos</summary>
									
									{#if grupo.requisitos}
										<div class="mt-3">
											<div class="font-bold opacity-60 text-[10px] uppercase tracking-widest mb-1">Pré-Requisitos</div>
											<div class="font-mono bg-base-200 p-2 rounded text-[11px] mb-2 leading-relaxed">
												{formatRequirements(grupo.requisitos)}
											</div>
											<div class="grid grid-cols-1 gap-1">
												{#each (formatRequirements(grupo.requisitos).match(/[A-Z]{3}\d{4}/g) || []) as code}
													<div class="flex justify-between items-center bg-base-100 px-2 py-1 rounded border border-base-200 text-[10px]">
														<div class="flex items-center gap-2">
															{#if checkCodeSatisfied(code)}
																<span class="text-success font-bold">✓</span>
															{:else}
																<span class="text-base-300">•</span>
															{/if}
															<span class="font-medium">{code}</span>
															<span class="opacity-60 truncate max-w-[150px]">
																{data.detalhes?.[code]?.nome || "Carregando..."}
															</span>
														</div>
														<span class="opacity-40">
															{data.detalhes?.[code]?.chTotal || "?"}h
														</span>
													</div>
												{/each}
											</div>
										</div>
									{/if}

									{#if grupo.equivalencias}
										<div class="mt-4">
											<div class="font-bold opacity-60 text-[10px] uppercase tracking-widest mb-1">Lógica de Equivalência</div>
											<div class="font-mono bg-base-200 p-2 rounded text-[11px]">
												{formatRequirements(grupo.equivalencias)}
											</div>
											<div class="grid grid-cols-1 gap-1 mt-2">
												{#each (formatRequirements(grupo.equivalencias).match(/[A-Z]{3}\d{4}/g) || []) as code}
													<div class="flex justify-between items-center bg-base-100 px-2 py-1 rounded border border-base-200 text-[10px]">
														<div class="flex items-center gap-2">
															{#if checkCodeSatisfied(code)}
																<span class="text-success font-bold">✓</span>
															{:else}
																<span class="text-base-300">•</span>
															{/if}
															<span class="font-medium">{code}</span>
															<span class="opacity-60 truncate max-w-[150px]">
																{data.detalhes?.[code]?.nome || "Carregando..."}
															</span>
														</div>
														<span class="opacity-40">
															{data.detalhes?.[code]?.chTotal || "?"}h
														</span>
													</div>
												{/each}
											</div>
										</div>
									{/if}
								</details>
							{/if}

							<div class="divider my-2 opacity-30"></div>
							
							<div class="space-y-2 mt-2">
								<h3 class="text-[10px] font-bold opacity-50 uppercase tracking-widest">Turmas Ofertadas</h3>
								{#each grupo.turmas as turma}
									{@const conflito = verificarConflito(turma, selecionadas)}
									{@const isSelected = selecionadas.some(s => s.idTurma === turma.idTurma)}
									{@const canSelect = !isDone && !isEnrolled && reqsMet}
									
									<button 
										type="button"
										class="w-full text-left p-3 rounded-lg border transition-all flex justify-between items-center hover:bg-base-200 disabled:opacity-40 disabled:grayscale disabled:cursor-not-allowed"
										class:bg-primary-content={isSelected}
										class:border-primary={isSelected}
										class:border-base-300={!isSelected}
										class:shadow-md={isSelected}
										disabled={!isSelected && (!canSelect || conflito.temConflito)}
										onmouseenter={() => hoverTurma = turma}
										onmouseleave={() => hoverTurma = null}
										onclick={() => toggleTurma(turma, grupo)}
									>
										<div class="flex flex-col gap-0.5">
											<div class="font-bold text-sm">Turma {turma.codigoTurma}</div>
											<div class="text-[11px] opacity-70 flex items-center gap-1">
												<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
												{turma.docentes?.map(d => d.nome).join(', ') || 'A definir'}
											</div>
											{#if conflito.temConflito && !isSelected}
												<div class="text-[10px] text-error font-bold mt-1 bg-error/10 px-2 py-0.5 rounded w-fit">
													⚠️ Choque com {conflito.conflitaCom}
												</div>
											{/if}
										</div>
										{#if isSelected}
											<div class="bg-primary text-primary-content p-1 rounded-full">
												<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 00-1.414 1.414l4.5 4.5a1 1 0 001.414 0l8.5-8.5a1 1 0 000-1.414z" clip-rule="evenodd" /></svg>
											</div>
										{:else}
											<div class="w-6 h-6 border-2 border-base-300 rounded-full"></div>
										{/if}
									</button>
								{/each}
								{#if grupo.turmas.length === 0}
									<div class="text-xs opacity-50 text-center py-4 italic">Nenhuma turma encontrada para este semestre.</div>
								{/if}
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>

		<div class="lg:w-[450px] shrink-0 flex flex-col gap-4 sticky top-4 h-[calc(100vh-2rem)]">
			<div class="flex-1 overflow-y-auto flex flex-col gap-4 pr-1">
				<WeeklyCalendar 
					turmasSelecionadas={selecionadas} 
					turmaEmHover={hoverTurma} 
				/>
				
				{#if selecionadas.length > 0}
					<div class="card bg-base-100 shadow-xl border border-base-300">
						<div class="card-body p-4">
							<h3 class="font-black text-[10px] uppercase tracking-tighter opacity-50 mb-3">Matérias Selecionadas ({selecionadas.length})</h3>
							<div class="space-y-2">
								{#each selecionadas as sel}
									<div class="flex justify-between items-center bg-base-200 rounded-lg p-2.5 text-xs group hover:bg-base-300 transition-colors"
										 onmouseenter={() => hoverTurma = sel}
										 onmouseleave={() => hoverTurma = null}
									>
										<div class="flex flex-col overflow-hidden flex-1">
											<span class="font-bold truncate">{sel.codigoComponente}</span>
											<span class="truncate opacity-70 text-[10px]">{sel.nomeComponente}</span>
										</div>
										<button class="btn btn-ghost btn-xs btn-square text-error opacity-0 group-hover:opacity-100 transition-opacity" 
												onclick={() => toggleTurma(sel, null)}
												title="Remover disciplina">
											<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
										</button>
									</div>
								{/each}
							</div>
						</div>
					</div>
				{/if}
			</div>

			<div class="stats shadow-xl w-full bg-primary text-primary-content border-none shrink-0">
				<div class="stat place-items-center py-3">
					<div class="stat-title text-primary-content/70 text-[10px] font-bold uppercase">Carga Horária</div>
					<div class="stat-value text-2xl">{totalHoras}h</div>
					<div class="stat-desc text-primary-content/60 text-[10px]">Semanal estimada</div>
				</div>
				
				<div class="stat place-items-center py-3">
					<div class="stat-title text-primary-content/70 text-[10px] font-bold uppercase">Matérias</div>
					<div class="stat-value text-2xl">{selecionadas.length}</div>
					<div class="stat-desc text-primary-content/60 text-[10px]">Selecionadas</div>
				</div>
			</div>
		</div>

	</div>
</div>

<style>
	/* Esconde scrollbar mas mantém funcionalidade */
	.overflow-y-auto {
		scrollbar-width: thin;
		scrollbar-color: hsl(var(--bc) / 0.2) transparent;
	}
</style>
