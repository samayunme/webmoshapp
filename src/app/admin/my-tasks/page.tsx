"use client"

import { AdminTaskManager } from "@/components/admin-task-manager"

export default function AdminMyTasksPage() {
  return (
    <div className="w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          My tasks
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your own to-do list for admin work.
        </p>
      </div>
      <AdminTaskManager />
    </div>
  )
}
