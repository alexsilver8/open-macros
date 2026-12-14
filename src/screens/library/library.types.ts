export type LibraryTab = 'foods' | 'meals'

export interface LibraryRowProps {
  index: number
  to: string
  title: string
  detail: string
}
