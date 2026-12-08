import type { ArtbookData } from '../artbook-data'

type ViewLink = { path: string; label: string }

export type ArtbookViewProps = { artbook: ArtbookData; otherViews: ViewLink[] }

export const ViewNavigation = ({ links }: { links: ViewLink[] }) => (
  <nav class="artbook-view-navigation" aria-label="切换画册视图">
    {links.map(({ path, label }) => <a key={path} href={path}>{label}</a>)}
  </nav>
)
