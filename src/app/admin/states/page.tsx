"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { DeleteConfirmDialog } from "@/components/delete-confirm-dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PlusIcon, Trash2Icon, MapPinIcon, Loader2Icon } from "lucide-react"
import { BrandLoader } from "@/components/brand-loader"

type Draft = { fee: string; note: string; active: boolean; position: string }

export default function AdminStatesPage() {
  const utils = trpc.useUtils()
  const { data: states, isLoading } = trpc.usStates.listAll.useQuery()

  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string
    name: string
  } | null>(null)
  const [newState, setNewState] = useState({
    code: "",
    name: "",
    fee: "",
    note: "",
  })

  const invalidate = () => {
    utils.usStates.listAll.invalidate()
    utils.usStates.list.invalidate()
  }

  const update = trpc.usStates.update.useMutation({
    onSuccess: (s) => {
      invalidate()
      setDrafts((d) => {
        const next = { ...d }
        delete next[s.id]
        return next
      })
      toast.success(`${s.name} saved`)
    },
    onError: (e) => toast.error(e.message),
  })

  const create = trpc.usStates.create.useMutation({
    onSuccess: (s) => {
      invalidate()
      setNewState({ code: "", name: "", fee: "", note: "" })
      toast.success(`${s.name} added`)
    },
    onError: (e) => toast.error(e.message),
  })

  const remove = trpc.usStates.delete.useMutation({
    onSuccess: () => {
      invalidate()
      setDeleteTarget(null)
      toast.success("State removed")
    },
    onError: (e) => toast.error(e.message),
  })

  // The draft for a row, falling back to what's saved.
  const draftFor = (s: {
    id: string
    fee: number
    note: string | null
    active: boolean
    position: number
  }): Draft =>
    drafts[s.id] ?? {
      fee: String(s.fee),
      note: s.note ?? "",
      active: s.active,
      position: String(s.position),
    }

  const setDraft = (id: string, patch: Partial<Draft>, base: Draft) =>
    setDrafts((d) => ({ ...d, [id]: { ...base, ...patch } }))

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          US States
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          States clients can register an LLC in. The fee is added to the
          formation invoice as its own line. Untick <em>Active</em> to hide a
          state from onboarding without deleting it.
        </p>
      </div>

      {/* Add a state */}
      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="new-code">Code</Label>
            <Input
              id="new-code"
              placeholder="WY"
              maxLength={2}
              value={newState.code}
              onChange={(e) =>
                setNewState((n) => ({
                  ...n,
                  code: e.target.value.toUpperCase(),
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-name">Name</Label>
            <Input
              id="new-name"
              placeholder="Wyoming"
              value={newState.name}
              onChange={(e) =>
                setNewState((n) => ({ ...n, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-fee">Fee (USD)</Label>
            <Input
              id="new-fee"
              type="number"
              min={0}
              step="0.01"
              placeholder="100"
              value={newState.fee}
              onChange={(e) =>
                setNewState((n) => ({ ...n, fee: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-note">Note (optional)</Label>
            <Input
              id="new-note"
              placeholder="No annual report"
              value={newState.note}
              onChange={(e) =>
                setNewState((n) => ({ ...n, note: e.target.value }))
              }
            />
          </div>
          <div className="flex items-end">
            <Button
              className="w-full"
              disabled={
                create.isPending ||
                newState.code.length !== 2 ||
                !newState.name.trim() ||
                newState.fee === "" ||
                Number.isNaN(Number(newState.fee))
              }
              onClick={() =>
                create.mutate({
                  code: newState.code,
                  name: newState.name.trim(),
                  fee: Number(newState.fee),
                  note: newState.note.trim() || undefined,
                })
              }
            >
              {create.isPending ? (
                <Loader2Icon className="mr-1.5 size-4 animate-spin" />
              ) : (
                <PlusIcon className="mr-1.5 size-4" />
              )}
              Add state
            </Button>
          </div>
        </CardContent>
      </Card>

      {states?.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <MapPinIcon className="size-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No states yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-20">Order</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="w-32">Fee (USD)</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="w-20">Active</TableHead>
                <TableHead className="w-32">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {states?.map((s) => {
                const d = draftFor(s)
                const dirty =
                  d.fee !== String(s.fee) ||
                  d.note !== (s.note ?? "") ||
                  d.active !== s.active ||
                  d.position !== String(s.position)
                const feeInvalid = d.fee === "" || Number.isNaN(Number(d.fee))
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      <Input
                        type="number"
                        className="w-16"
                        value={d.position}
                        onChange={(e) =>
                          setDraft(s.id, { position: e.target.value }, d)
                        }
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      {s.name}
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {s.code}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        aria-invalid={feeInvalid}
                        value={d.fee}
                        onChange={(e) =>
                          setDraft(s.id, { fee: e.target.value }, d)
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={d.note}
                        placeholder="—"
                        onChange={(e) =>
                          setDraft(s.id, { note: e.target.value }, d)
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Checkbox
                        checked={d.active}
                        onCheckedChange={(v) =>
                          setDraft(s.id, { active: v === true }, d)
                        }
                        aria-label={`${s.name} active`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          disabled={!dirty || feeInvalid || update.isPending}
                          onClick={() =>
                            update.mutate({
                              id: s.id,
                              fee: Number(d.fee),
                              note: d.note.trim(),
                              active: d.active,
                              position: Number(d.position) || 0,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="size-8 text-red-500"
                          onClick={() =>
                            setDeleteTarget({ id: s.id, name: s.name })
                          }
                        >
                          <Trash2Icon className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <DeleteConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete state"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from onboarding? Companies already registered there keep their state. This cannot be undone.`
            : ""
        }
        onConfirm={() => deleteTarget && remove.mutate({ id: deleteTarget.id })}
        loading={remove.isPending}
      />
    </div>
  )
}
