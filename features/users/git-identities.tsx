"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Trash2Icon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/app/native-select"

import { addGitIdentity, removeGitIdentity } from "./actions"

export type GitIdentity = {
  id: string
  provider: string
  username: string | null
  external_id: string | null
  /** team account used by several people; removing only drops this person */
  shared?: boolean
}

/** GitLab/GitHub accounts of one person. Only admins can add or remove. */
export function GitIdentities({
  profileId,
  items,
  onChanged,
  readOnly = false,
}: {
  profileId: string
  items: GitIdentity[]
  onChanged?: () => void
  readOnly?: boolean
}) {
  const [provider, setProvider] = useState<"gitlab" | "github">("gitlab")
  const [username, setUsername] = useState("")
  const [pending, start] = useTransition()

  function add() {
    start(async () => {
      const res = await addGitIdentity({ profile_id: profileId, provider, username })
      if (!res.ok) return void toast.error(res.error)
      toast.success(res.message)
      setUsername("")
      onChanged?.()
    })
  }

  function remove(id: string, shared?: boolean) {
    start(async () => {
      const res = await removeGitIdentity(id, shared ? { sharedMemberOf: profileId } : undefined)
      if (!res.ok) return void toast.error(res.error)
      onChanged?.()
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          ยังไม่ได้ผูกบัญชี — push และ MR/PR ของคนนี้จะยังไม่ถูกนับเป็นค่าแนะนำ
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((g) => (
            <li key={g.id} className="flex items-center gap-2 text-sm">
              <Badge variant="outline">{g.provider}</Badge>
              <span className="min-w-0 flex-1 truncate">
                {g.username ? `@${g.username}` : "—"}
                {g.external_id ? <span className="text-muted-foreground"> · id {g.external_id}</span> : null}
              </span>
              {g.shared ? <Badge variant="secondary">บัญชีร่วม</Badge> : null}
              {readOnly ? null : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={g.shared ? "ออกจากบัญชีร่วม" : "ลบ"}
                  disabled={pending}
                  onClick={() => remove(g.id, g.shared)}
                >
                  <Trash2Icon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {readOnly ? null : (
        <div className="grid grid-cols-[6.5rem_1fr_auto] gap-2">
          <NativeSelect
            aria-label="Provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value as "gitlab" | "github")}
          >
            <option value="gitlab">GitLab</option>
            <option value="github">GitHub</option>
          </NativeSelect>
          <Input
            placeholder="username (ไม่ต้องมี @)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Button variant="outline" disabled={pending || !username.trim()} onClick={add}>
            เพิ่ม
          </Button>
        </div>
      )}
    </div>
  )
}
