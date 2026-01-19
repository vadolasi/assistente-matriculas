<script lang="ts">
  import type { NoExpressao } from "$lib/logic/requirementsParser";

  interface Props {
    node: NoExpressao;
    historico?: string[];
  }

  let { node, historico = [] }: Props = $props();

  let isCompleted = $derived(node.tipo === "materia" && historico.includes(node.codigo));
</script>

{#if node.tipo === "materia"}
  <span class="badge badge-sm {isCompleted ? 'badge-success' : 'badge-neutral'}">
    {node.codigo}
    {#if isCompleted}
      <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 ml-1" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 00-1.414 1.414l4.5 4.5a1 1 0 001.414 0l8.5-8.5a1 1 0 000-1.414z" clip-rule="evenodd" />
      </svg>
    {/if}
  </span>
{:else}
  <div class="flex flex-col gap-1 border-l-2 border-base-300 pl-2 my-1">
    <div class="text-[10px] font-bold text-base-content/50 uppercase tracking-wider">{node.operador}</div>
    <div class="flex flex-wrap gap-1 items-center">
      {#each node.itens as item}
        <svelte:self node={item} {historico} />
      {/each}
    </div>
  </div>
{/if}