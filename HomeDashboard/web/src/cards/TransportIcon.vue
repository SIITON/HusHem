<script setup>
import { Bus, Ship, TrainFront, TramFront, TrainFrontTunnel, Signpost } from '@lucide/vue'
defineProps({ mode: String })
const icons = { BUS: Bus, SHIP: Ship, TRAIN: TrainFront, TRAM: TramFront, METRO: TrainFrontTunnel }
</script>
<template><component :is="icons[mode] || Signpost" aria-hidden="true" /></template>
