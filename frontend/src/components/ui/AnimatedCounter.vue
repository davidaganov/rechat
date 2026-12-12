<script setup lang="ts">
import gsap from "gsap"
import { onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { getIntlLocale } from "@/i18n"

const props = withDefaults(
  defineProps<{
    value: number
    decimals?: number
    duration?: number
  }>(),
  {
    decimals: 0,
    duration: 1.1
  }
)

const { locale } = useI18n()
const displayValue = ref("0")

const animateValue = () => {
  const target = Number(props.value || 0)
  const proxy = { val: 0 }
  gsap.to(proxy, {
    val: target,
    duration: props.duration,
    ease: "power3.out",
    onUpdate: () => {
      displayValue.value = proxy.val.toLocaleString(getIntlLocale(locale.value), {
        minimumFractionDigits: props.decimals,
        maximumFractionDigits: props.decimals
      })
    }
  })
}

watch(() => props.value, animateValue)
onMounted(animateValue)
</script>

<template>
  <span>{{ displayValue }}</span>
</template>
