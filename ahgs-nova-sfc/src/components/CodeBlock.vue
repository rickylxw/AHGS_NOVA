<script setup>
import CopyButton from "./CopyButton.vue";

defineProps({
    code: { type: String, default: "" },
    maxHeight: { type: String, default: "" },
    label: { type: String, default: "Python" },
});
</script>

<template>
    <div class="code-container">
        <div class="code-head">
            <span class="mono">{{ label }}</span>
            <CopyButton :text="code" inline />
        </div>
        <pre :style="maxHeight ? { maxHeight } : null">{{ code }}</pre>
    </div>
</template>
