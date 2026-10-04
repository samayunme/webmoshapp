"use client"

import { useState } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Field, FieldLabel, FieldError } from "@/components/ui/field"

const schema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z.string().email("Valid email required"),
  phone: z.string().min(1, "Phone number is required"),
  dateOfBirth: z.string().min(1, "Date of birth is required"),
  address: z.string().min(1, "Residential address is required"),
})

type Schema = z.infer<typeof schema>

interface StepDirectorProps {
  onNext: (data: { director: Schema }) => void
  initialValues?: Schema
  formId?: string
}

const fields = [
  {
    name: "firstName" as const,
    label: "First Name",
    type: "text",
    placeholder: "John",
  },
  {
    name: "lastName" as const,
    label: "Last Name",
    type: "text",
    placeholder: "Doe",
  },
  {
    name: "email" as const,
    label: "Email",
    type: "email",
    placeholder: "john@example.com",
  },
  {
    name: "phone" as const,
    label: "Phone Number",
    type: "tel",
    placeholder: "+44 7700 900000",
  },
  {
    name: "dateOfBirth" as const,
    label: "Date of Birth",
    type: "date",
    placeholder: "",
  },
  {
    name: "address" as const,
    label: "Residential Address",
    type: "text",
    placeholder: "123 Main Street, London",
  },
] as const

export function StepDirector({
  onNext,
  initialValues,
  formId = "step-form",
}: StepDirectorProps) {
  const { control, handleSubmit } = useForm<Schema>({
    resolver: zodResolver(schema),
    defaultValues: initialValues || {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      dateOfBirth: "",
      address: "",
    },
  })

  const onSubmit = (data: Schema) => {
    onNext({ director: data })
  }

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Add Director</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Provide details for the company director.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <Controller
            key={field.name}
            name={field.name}
            control={control}
            render={({ field: controllerField, fieldState }) => (
              <div
                className={
                  field.name === "address" || field.name === "email"
                    ? "sm:col-span-2"
                    : ""
                }
              >
                <Field data-invalid={!!fieldState.error}>
                  <FieldLabel htmlFor={field.name}>{field.label}</FieldLabel>
                  {field.name === "dateOfBirth" ? (
                    <DobPicker
                      value={(controllerField.value as string) ?? ""}
                      onChange={controllerField.onChange}
                      invalid={!!fieldState.error}
                    />
                  ) : (
                    <Input
                      id={field.name}
                      type={field.type}
                      placeholder={field.placeholder}
                      value={controllerField.value as string}
                      onChange={controllerField.onChange}
                      aria-invalid={!!fieldState.error}
                    />
                  )}
                  {fieldState.error && (
                    <FieldError
                      errors={[{ message: fieldState.error.message }]}
                    />
                  )}
                </Field>
              </div>
            )}
          />
        ))}
      </div>
    </form>
  )
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: CURRENT_YEAR - 1920 + 1 }, (_, i) =>
  String(CURRENT_YEAR - i),
)
const pad = (n: number) => String(n).padStart(2, "0")
const DAYS = Array.from({ length: 31 }, (_, i) => pad(i + 1))

/**
 * Date of birth as three dropdowns — Day / Month (short name) / Year — that
 * compose into a "YYYY-MM-DD" string (empty until all three are chosen, so the
 * required validation still fires).
 */
function DobPicker({
  value,
  onChange,
  invalid,
}: {
  value: string
  onChange: (v: string) => void
  invalid?: boolean
}) {
  const parts = (value || "").split("-")
  const [year, setYear] = useState(parts[0] ?? "")
  const [month, setMonth] = useState(parts[1] ?? "")
  const [day, setDay] = useState(parts[2] ?? "")

  const update = (y: string, m: string, d: string) => {
    setYear(y)
    setMonth(m)
    setDay(d)
    onChange(y && m && d ? `${y}-${m}-${d}` : "")
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      <Select value={day} onValueChange={(v) => update(year, month, v)}>
        <SelectTrigger aria-invalid={invalid}>
          <SelectValue placeholder="Day" />
        </SelectTrigger>
        <SelectContent>
          {DAYS.map((d) => (
            <SelectItem key={d} value={d}>
              {Number(d)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={month} onValueChange={(v) => update(year, v, day)}>
        <SelectTrigger aria-invalid={invalid}>
          <SelectValue placeholder="Month" />
        </SelectTrigger>
        <SelectContent>
          {MONTHS.map((label, i) => (
            <SelectItem key={label} value={pad(i + 1)}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={year} onValueChange={(v) => update(v, month, day)}>
        <SelectTrigger aria-invalid={invalid}>
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent>
          {YEARS.map((y) => (
            <SelectItem key={y} value={y}>
              {y}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
