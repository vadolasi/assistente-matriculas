<script lang="ts">
	import { createMutation } from "@tanstack/svelte-query"
  import type { PageProps } from "./$types"
	import httpClient from "$lib/httpClient"
	import { goto } from "$app/navigation"

	let { data }: PageProps = $props()

  let loading = $state(false)

  const selectVinculoMutation = createMutation(() => ({
    mutationKey: ["select-vinculo"],
    mutationFn: async (vinculoId: number) => {
      const { data } = await httpClient.user["set-vinculo"]({ vinculoId }).post()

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
    <h1 class="text-xl font-bold">Seleção de Vínculo</h1>
    <p>Selecione o vínculo que deseja utilizar:</p>

    {#await data.vinculos}
      <span class="loading loading-spinner loading-xl"></span>
    {:then vinculos}
      <ul class="list-none flex flex-col gap-4">
        {#each vinculos as vinculo}
          <li>
            <button type="button" title={`Selecionar vínculo ${vinculo.lotacao}`} class="w-full card border rounded-lg cursor-pointer" onclick={() => selectVinculoMutation.mutate(vinculo["id-vinculo"])}>
              <div class="card-body">
                <p>{vinculo["tipo-vinculo"]}</p>
                <h2 class="card-title">{vinculo.lotacao}</h2>
                <p>{vinculo.identificador}</p>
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
