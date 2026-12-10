"use client"

import Link from "next/link"
import { useForm, useFieldArray, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { PlusIcon, XIcon, PaletteIcon, MonitorIcon } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"

const schema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().min(1, "Description is required"),
  features: z
    .array(z.object({ value: z.string().min(1, "Feature cannot be empty") }))
    .min(1, "At least one feature required"),
  requirements: z.array(
    z.object({ value: z.string().min(1, "Requirement cannot be empty") }),
  ),
  checklistSteps: z.array(
    z.object({ value: z.string().min(1, "Step cannot be empty") }),
  ),
  stuckAfterDays: z.string(),
  price: z.string().min(1, "Price is required"),
  country: z.enum(["us", "uk", "any"]),
  type: z.enum(["general", "wordpress"]),
  category: z.enum(["none", "stripe", "paypal", "wise"]),
  requiresRdp: z.boolean(),
})

type Schema = z.infer<typeof schema>

const defaultValues: Schema = {
  title: "",
  description: "",
  features: [{ value: "" }],
  requirements: [],
  checklistSteps: [],
  stuckAfterDays: "",
  price: "",
  country: "us",
  type: "general",
  category: "none",
  requiresRdp: false,
}

function parseForm(data: Schema) {
  return {
    title: data.title,
    description: data.description,
    features: data.features.map((f) => f.value),
    requirements: data.requirements.map((r) => r.value.trim()).filter(Boolean),
    checklistSteps: data.checklistSteps
      .map((c) => c.value.trim())
      .filter(Boolean),
    stuckAfterDays: data.stuckAfterDays.trim()
      ? Number.parseInt(data.stuckAfterDays, 10)
      : null,
    price: parseFloat(data.price),
    country:
      data.type === "wordpress" || data.country === "any" ? null : data.country,
    type: data.type,
    category: data.category === "none" ? null : data.category,
    // WordPress collects its own hosting access, so RDP only applies elsewhere.
    requiresRdp: data.type === "wordpress" ? false : data.requiresRdp,
  }
}

export function ServiceForm({
  defaultValues: initial = defaultValues,
  onSubmit,
  loading,
  submitLabel = "Save",
  onCancel,
}: {
  defaultValues?: Schema
  onSubmit: (data: ReturnType<typeof parseForm>) => void
  loading: boolean
  submitLabel?: string
  onCancel?: () => void
}) {
  const form = useForm<Schema>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "features",
  })

  const reqArray = useFieldArray({
    control: form.control,
    name: "requirements",
  })

  const stepsArray = useFieldArray({
    control: form.control,
    name: "checklistSteps",
  })

  const serviceType = form.watch("type")
  const isWordpress = serviceType === "wordpress"

  return (
    <form
      onSubmit={form.handleSubmit((data) => onSubmit(parseForm(data)))}
      className="max-w-md space-y-5"
    >
      <Controller
        control={form.control}
        name="title"
        render={({ field, fieldState }) => (
          <Field>
            <FieldLabel>Title</FieldLabel>
            <FieldContent>
              <Input placeholder="e.g. Registered Agent" {...field} />
              <FieldError errors={[fieldState.error]} />
            </FieldContent>
          </Field>
        )}
      />
      {!isWordpress && (
        <Controller
          control={form.control}
          name="country"
          render={({ field, fieldState }) => (
            <Field>
              <FieldLabel>Country</FieldLabel>
              <FieldContent>
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any country</SelectItem>
                    <SelectItem value="us">United States</SelectItem>
                    <SelectItem value="uk">United Kingdom</SelectItem>
                  </SelectContent>
                </Select>
                <FieldError errors={[fieldState.error]} />
              </FieldContent>
            </Field>
          )}
        />
      )}
      <Controller
        control={form.control}
        name="type"
        render={({ field, fieldState }) => (
          <Field>
            <FieldLabel>Service type</FieldLabel>
            <FieldContent>
              <Select onValueChange={field.onChange} value={field.value}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General</SelectItem>
                  <SelectItem value="wordpress">
                    WordPress development
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                WordPress services will ask the customer for cPanel / WP-admin
                access and a theme (demo or custom).
              </p>
              <FieldError errors={[fieldState.error]} />
            </FieldContent>
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="category"
        render={({ field, fieldState }) => (
          <Field>
            <FieldLabel>Category</FieldLabel>
            <FieldContent>
              <Select onValueChange={field.onChange} value={field.value}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No category</SelectItem>
                  <SelectItem value="stripe">Stripe</SelectItem>
                  <SelectItem value="paypal">PayPal</SelectItem>
                  <SelectItem value="wise">Wise</SelectItem>
                </SelectContent>
              </Select>
              <FieldError errors={[fieldState.error]} />
            </FieldContent>
          </Field>
        )}
      />
      {isWordpress && (
        <div className="rounded-lg border border-dashed border-sky-500/40 bg-sky-500/5 p-3">
          <div className="flex items-start gap-3">
            <PaletteIcon className="mt-0.5 size-4 shrink-0 text-sky-500" />
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-sm font-medium">Demo themes are shared</p>
                <p className="text-xs text-muted-foreground">
                  WordPress services are available to all customers regardless
                  of country. Demo themes are managed centrally — every
                  WordPress service offers the same catalog.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href="/admin/wordpress-demo">Manage demo themes</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
      {!isWordpress && (
        <Controller
          control={form.control}
          name="requiresRdp"
          render={({ field }) => (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/30">
              <Checkbox
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
                className="mt-0.5"
              />
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <MonitorIcon className="size-4 text-sky-500" />
                  Requires RDP access
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  When a customer orders this service, they&apos;ll be asked to
                  provide RDP access (host / IP, username, password, and port).
                </p>
              </div>
            </label>
          )}
        />
      )}
      <Controller
        control={form.control}
        name="description"
        render={({ field, fieldState }) => (
          <Field>
            <FieldLabel>Description</FieldLabel>
            <FieldContent>
              <Textarea
                placeholder="Describe the service…"
                className="min-h-24"
                {...field}
              />
              <FieldError errors={[fieldState.error]} />
            </FieldContent>
          </Field>
        )}
      />
      <Field>
        <div className="flex items-center justify-between">
          <FieldLabel>Features</FieldLabel>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ value: "" })}
          >
            <PlusIcon className="mr-1 size-3" />
            Add feature
          </Button>
        </div>
        <FieldContent>
          <div className="space-y-2">
            {fields.map((field, index) => (
              <Controller
                key={field.id}
                control={form.control}
                name={`features.${index}.value`}
                render={({ field, fieldState }) => (
                  <div className="flex items-center gap-2">
                    <Input placeholder={`Feature ${index + 1}`} {...field} />
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 shrink-0 text-red-500"
                        onClick={() => remove(index)}
                      >
                        <XIcon className="size-4" />
                      </Button>
                    )}
                    <div className="hidden">
                      <FieldError errors={[fieldState.error]} />
                    </div>
                  </div>
                )}
              />
            ))}
          </div>
          <FieldError errors={[form.formState.errors.features]} />
        </FieldContent>
      </Field>

      <Field>
        <div className="flex items-center justify-between">
          <FieldLabel>Requirements</FieldLabel>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => reqArray.append({ value: "" })}
          >
            <PlusIcon className="mr-1 size-3" />
            Add requirement
          </Button>
        </div>
        <FieldContent>
          <p className="text-xs text-muted-foreground">
            Extra info the customer must provide when ordering this service
            (e.g. Domain name, Business address). Leave empty if none.
          </p>
          {reqArray.fields.length > 0 && (
            <div className="space-y-2">
              {reqArray.fields.map((field, index) => (
                <Controller
                  key={field.id}
                  control={form.control}
                  name={`requirements.${index}.value`}
                  render={({ field }) => (
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder={`Requirement ${index + 1}`}
                        {...field}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 shrink-0 text-red-500"
                        onClick={() => reqArray.remove(index)}
                      >
                        <XIcon className="size-4" />
                      </Button>
                    </div>
                  )}
                />
              ))}
            </div>
          )}
          <FieldError errors={[form.formState.errors.requirements?.root]} />
        </FieldContent>
      </Field>

      <Field>
        <div className="flex items-center justify-between">
          <FieldLabel>Checklist steps</FieldLabel>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => stepsArray.append({ value: "" })}
          >
            <PlusIcon className="mr-1 size-3" />
            Add step
          </Button>
        </div>
        <FieldContent>
          <p className="text-xs text-muted-foreground">
            Ordered steps copied onto each new order. Ticking them drives the
            order status (first ticked → processing, all ticked → completed).
            Leave empty to use the sensible default for this service type.
          </p>
          {stepsArray.fields.length > 0 && (
            <div className="space-y-2">
              {stepsArray.fields.map((field, index) => (
                <Controller
                  key={field.id}
                  control={form.control}
                  name={`checklistSteps.${index}.value`}
                  render={({ field }) => (
                    <div className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-right text-xs text-muted-foreground">
                        {index + 1}.
                      </span>
                      <Input placeholder={`Step ${index + 1}`} {...field} />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 shrink-0 text-red-500"
                        onClick={() => stepsArray.remove(index)}
                      >
                        <XIcon className="size-4" />
                      </Button>
                    </div>
                  )}
                />
              ))}
            </div>
          )}
          <FieldError errors={[form.formState.errors.checklistSteps?.root]} />
        </FieldContent>
      </Field>

      <Controller
        control={form.control}
        name="stuckAfterDays"
        render={({ field }) => (
          <Field>
            <FieldLabel>Stuck after (days)</FieldLabel>
            <FieldContent>
              <Input
                type="number"
                min={1}
                placeholder="Default (global setting)"
                {...field}
              />
              <p className="text-xs text-muted-foreground">
                Orders of this service unchanged for longer are flagged "stuck".
                Leave empty to use the global default.
              </p>
            </FieldContent>
          </Field>
        )}
      />

      <Controller
        control={form.control}
        name="price"
        render={({ field, fieldState }) => (
          <Field>
            <FieldLabel>Price (USD)</FieldLabel>
            <FieldContent>
              <Input
                type="number"
                min={0}
                step="0.01"
                placeholder="e.g. 49.00"
                {...field}
              />
              <FieldError errors={[fieldState.error]} />
            </FieldContent>
          </Field>
        )}
      />
      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? `${submitLabel}…` : submitLabel}
        </Button>
      </div>
    </form>
  )
}
