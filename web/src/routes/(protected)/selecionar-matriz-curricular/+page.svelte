<script lang="ts">
	import { createMutation } from "@tanstack/svelte-query"
  import type { PageProps } from "./$types"
	import httpClient from "$lib/httpClient"
	import { goto } from "$app/navigation"

	let { data }: PageProps = $props()

  let loading = $state(false)

  const turnos = {
    M: "Matutino",
    T: "Vespertino",
    N: "Noturno"
  }

  function getMatrizCurricularTurnoFullName(turnoAbbreviation: string, enfase: string | undefined) {
    return (enfase ? `${enfase} - ` : "") +
      turnoAbbreviation.split("").map((abbreviation) => turnos[abbreviation as keyof typeof turnos]).join("/")
  }

  const selectMatrizCurricularMutation = createMutation(() => ({
    mutationKey: ["select-matriz-curricular"],
    mutationFn: async (matrizCurricularId: number) => {
      const { data } = await httpClient.user["set-matriz-curricular"]({ matrizCurricularId }).post()

      return data
    },
    onMutate: () => {
      loading = true
    },
    onSuccess: () => {
      goto("/")
    },
    onError: () => {
      loading = false
    }
  }))
</script>

{#if loading}
  <main class="min-h-screen w-full flex flex-col items-center justify-center">
    <span class="loading loading-spinner loading-xl"></span>
  </main>
{:else}
  <main class="min-h-screen flex flex-col items-center justify-center gap-6 p-4 mx-auto max-w-prose">
    <h1 class="text-xl font-bold">Seleção de Matriz Curricular</h1>
    <p>Selecione a matriz curricular que você cursa:</p>

    {#await data.matrizesCurriculares}
      <span class="loading loading-spinner loading-xl"></span>
    {:then matrizesCurriculares}
      <ul class="list-none class flex flex-col gap-4">
        {#each matrizesCurriculares as matrizCurricular}
          <li>
            <button type="button" title={`Selecionar matriz curricular ${matrizCurricular["id-matriz-curricular"]}`} class="w-full card border rounded-lg cursor-pointer" onclick={() => selectMatrizCurricularMutation.mutate(matrizCurricular["id-matriz-curricular"])}>
              <div class="card-body">
                <h2 class="card-title">{getMatrizCurricularTurnoFullName(matrizCurricular.turno, matrizCurricular.enfase)}</h2>
              </div>
            </button>
          </li>
        {/each}
      </ul>
    {:catch error}
      <p class="text-red-600">Erro ao carregar vínculos: {error.message}</p>
    {/await}
  </main>
{/if}
