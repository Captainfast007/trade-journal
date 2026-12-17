import { Suspense } from "react"
import { PlaybookDetail } from "@/components/playbook-detail"

export default function PlaybookDetailPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading strategy…</div>}>
      <PlaybookDetail />
    </Suspense>
  )
}
