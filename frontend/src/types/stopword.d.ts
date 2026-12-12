declare module "stopword" {
  export const eng: string[]
  export const rus: string[]
  export const ukr: string[]
  export const removeStopwords: (tokens: string[], stopwords?: string[]) => string[]
}
