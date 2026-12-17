import { Suspense } from "react"
import { JournalSpace } from "@/components/journal-space"

export default function JournalPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading journal…</div>}>
      <JournalSpace />
    </Suspense>
  )
}
