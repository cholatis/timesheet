"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CopyIcon, Trash2Icon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"

import { addRepo, backfillRepo, removeRepo } from "./actions"

export type Repo = {
  id: string
  provider: string
  base_url: string
  repo_path: string
  external_id: string | null
}

export type WebhookInfo = {
  gitlabUrl: string
  githubUrl: string
  gitlabSecret: string | null
  githubSecret: string | null
}

function BackfillForm({ repos }: { repos: Repo[] }) {
  const [v, setV] = useState(() => ({
    repoId: repos[0]?.id ?? "",
    since: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10),
    until: new Date().toISOString().slice(0, 10),
  }))
  const [pending, start] = useTransition()
  if (!repos.length) return null
  // The form may have mounted before the first repo was added; never send a stale/empty id.
  const repoId = repos.some((r) => r.id === v.repoId) ? v.repoId : repos[0].id

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await backfillRepo({ ...v, repoId })
          if (!res.ok) return void toast.error(res.error)
          const d = res.data!
          toast.success(`ดึงมา push ${d.pushes} · merge ${d.merges} · เพิ่มใหม่ ${d.inserted}`)
        })
      }}
    >
      <div>
        <h3 className="text-sm font-medium">Backfill push / merge ย้อนหลัง</h3>
        <p className="text-xs text-muted-foreground">
          ดึงผ่าน REST API (ต้องตั้ง GITLAB_API_TOKEN / GITHUB_API_TOKEN ใน Supabase) — ใช้ตอนผูก repo ใหม่ ข้อมูลซ้ำจะถูกข้าม · GitHub ให้ประวัติ push ย้อนหลังได้ราว 90 วัน
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_10rem_auto]">
        <NativeSelect aria-label="Repo" value={repoId} onChange={(e) => setV({ ...v, repoId: e.target.value })}>
          {repos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.provider} · {r.repo_path}
            </option>
          ))}
        </NativeSelect>
        <Input type="date" aria-label="ตั้งแต่" value={v.since} onChange={(e) => setV({ ...v, since: e.target.value })} />
        <Input type="date" aria-label="ถึง" value={v.until} onChange={(e) => setV({ ...v, until: e.target.value })} />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "กำลังดึง…" : "Backfill"}
        </Button>
      </div>
    </form>
  )
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-2 py-1.5 text-xs">{value}</code>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`คัดลอก ${label}`}
          onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("คัดลอกแล้ว"))}
        >
          <CopyIcon />
        </Button>
      </div>
    </div>
  )
}

export function ReposTab({
  projectId,
  repos,
  canEdit,
  webhook,
}: {
  projectId: string
  repos: Repo[]
  canEdit: boolean
  webhook: WebhookInfo | null
}) {
  const router = useRouter()
  const [v, setV] = useState({ provider: "gitlab" as "gitlab" | "github", base_url: "https://gitlab.com", repo_path: "", external_id: "" })
  const [pending, start] = useTransition()

  return (
    <div className="flex flex-col gap-5">
      <Table>
        <thead>
          <tr>
            <Th>Provider</Th>
            <Th>Repo</Th>
            <Th>Project ID</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {repos.length === 0 ? (
            <EmptyRow colSpan={4}>ยังไม่ได้ผูก repo</EmptyRow>
          ) : (
            repos.map((r) => (
              <tr key={r.id}>
                <Td>
                  <Badge variant="outline">{r.provider}</Badge>
                </Td>
                <Td>
                  <a href={`${r.base_url}/${r.repo_path}`} target="_blank" rel="noreferrer" className="hover:underline">
                    {r.base_url.replace(/^https?:\/\//, "")}/{r.repo_path}
                  </a>
                </Td>
                <Td className="text-muted-foreground tabular-nums">{r.external_id ?? "—"}</Td>
                <Td className="text-right">
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="ลบ"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await removeRepo(projectId, r.id)
                          if (!res.ok) return void toast.error(res.error)
                          router.refresh()
                        })
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  ) : null}
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>

      {canEdit ? (
        <form
          className="grid gap-2 sm:grid-cols-[7rem_12rem_1fr_7rem_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            start(async () => {
              const res = await addRepo(projectId, v)
              if (!res.ok) return void toast.error(res.error)
              toast.success(res.message)
              setV((p) => ({ ...p, repo_path: "", external_id: "" }))
              router.refresh()
            })
          }}
        >
          <NativeSelect
            aria-label="Provider"
            value={v.provider}
            onChange={(e) => {
              const provider = e.target.value as "gitlab" | "github"
              setV((p) => ({ ...p, provider, base_url: provider === "github" ? "https://github.com" : "https://gitlab.com" }))
            }}
          >
            <option value="gitlab">GitLab</option>
            <option value="github">GitHub</option>
          </NativeSelect>
          <Input aria-label="Base URL" value={v.base_url} onChange={(e) => setV((p) => ({ ...p, base_url: e.target.value }))} />
          <Input aria-label="Repo path" placeholder="group/project" required value={v.repo_path} onChange={(e) => setV((p) => ({ ...p, repo_path: e.target.value }))} />
          <Input aria-label="Project ID" placeholder="ID (GitLab)" value={v.external_id} onChange={(e) => setV((p) => ({ ...p, external_id: e.target.value }))} />
          <Button type="submit" variant="outline" disabled={pending}>
            ผูก repo
          </Button>
        </form>
      ) : null}

      {canEdit ? <BackfillForm repos={repos} /> : null}

      {webhook ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <div>
            <h3 className="text-sm font-medium">ตั้งค่า Webhook</h3>
            <p className="text-xs text-muted-foreground">
              GitLab: Settings → Webhooks → ติ๊ก Push events + Merge request events, ใส่ URL และ Secret token · GitHub:
              Settings → Webhooks → Content type application/json, เลือก event = Pushes + Pull requests
            </p>
          </div>
          <CopyField label="GitLab URL" value={webhook.gitlabUrl} />
          {webhook.gitlabSecret ? <CopyField label="GitLab secret token" value={webhook.gitlabSecret} /> : null}
          <CopyField label="GitHub URL" value={webhook.githubUrl} />
          {webhook.githubSecret ? <CopyField label="GitHub secret" value={webhook.githubSecret} /> : null}
        </div>
      ) : null}
    </div>
  )
}
