"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PlanMapping } from "@/lib/excel-plan/parse"

import { ImportTab } from "./import-tab"
import { MembersTab, type Member, type PersonOption } from "./members-tab"
import { ProjectForm } from "./project-form"
import { ReposTab, type Repo, type WebhookInfo } from "./repos-tab"
import { TasksTab, type Task } from "./tasks-tab"
import type { ProjectRow } from "./types"

export function ProjectDetail({
  project,
  members,
  people,
  repos,
  tasks,
  mapping,
  isAdmin,
  isPm,
  webhook,
}: {
  project: ProjectRow
  members: Member[]
  people: PersonOption[]
  repos: Repo[]
  tasks: Task[]
  mapping: PlanMapping
  isAdmin: boolean
  isPm: boolean
  webhook: WebhookInfo | null
}) {
  const router = useRouter()
  const canManage = isAdmin || isPm

  return (
    <div className="flex flex-col gap-4">
      <Link href="/projects" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Projects
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <span className="size-3 rounded-full" style={{ backgroundColor: project.color }} />
        <h1 className="text-xl font-semibold">
          {project.code} · {project.name}
        </h1>
        <Badge variant={project.status === "active" ? "success-light" : "outline"}>
          {project.status === "active" ? "Active" : "Closed"}
        </Badge>
      </div>

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">สมาชิก ({members.length})</TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({tasks.filter((t) => !t.archived).length})</TabsTrigger>
          {canManage ? <TabsTrigger value="import">นำเข้าแผน</TabsTrigger> : null}
          <TabsTrigger value="repos">Repos ({repos.length})</TabsTrigger>
          <TabsTrigger value="info">ข้อมูลโครงการ</TabsTrigger>
        </TabsList>
        <Card className="mt-2">
          <CardContent>
            <TabsContent value="members">
              <MembersTab
                projectId={project.id}
                members={members}
                people={people}
                canEdit={canManage}
                canAssignPm={isAdmin}
              />
            </TabsContent>
            <TabsContent value="tasks">
              <TasksTab tasks={tasks} />
            </TabsContent>
            {canManage ? (
              <TabsContent value="import">
                <ImportTab projectId={project.id} mapping={mapping} canEditMapping={isAdmin} />
              </TabsContent>
            ) : null}
            <TabsContent value="repos">
              <ReposTab projectId={project.id} repos={repos} canEdit={isAdmin} webhook={webhook} />
            </TabsContent>
            <TabsContent value="info" className="max-w-xl">
              <ProjectForm project={project} readOnly={!isAdmin} onSaved={() => router.refresh()} />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
    </div>
  )
}
