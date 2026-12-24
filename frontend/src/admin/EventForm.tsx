import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { TYPE_NAMES } from '../event/events'
import { FormField } from '../FormField'
import { explain, type EventInfo } from './programme'

/** Khớp với `ProgrammeController.EventInfo`. */
const MAX_TITLE = 120
const MAX_DESCRIPTION = 1000
const MAX_MINUTES = 600

type Problems = Partial<Record<keyof EventInfo, string>>

type Props = {
  first?: EventInfo
  action: string
  /** Trả về câu báo đã xong, hoặc không trả gì nếu đã chuyển sang trang khác. */
  onSave: (info: EventInfo) => Promise<string | undefined>
}

/** Tên, loại, thời lượng và mô tả của sự kiện. */
export function EventForm({ first, action, onSave }: Props) {
  const { setAccount } = useAccount()
  const [title, setTitle] = useState(first?.title ?? '')
  const [type, setType] = useState<EventInfo['type']>(first?.type ?? 'MOVIE')
  const [minutes, setMinutes] = useState(String(first?.durationMinutes ?? ''))
  const [description, setDescription] = useState(first?.description ?? '')
  const [problems, setProblems] = useState<Problems>({})
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const [isSending, setIsSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [problems])

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    const durationMinutes = Number(minutes)
    const found: Problems = {}
    if (!title.trim()) found.title = 'Nhập tên sự kiện.'
    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > MAX_MINUTES
    ) {
      found.durationMinutes = `Nhập số phút, từ 1 tới ${MAX_MINUTES}.`
    }
    if (!description.trim()) found.description = 'Nhập vài câu giới thiệu.'
    setProblems(found)
    setMessage(null)
    if (Object.keys(found).length > 0) return
    setIsSending(true)
    try {
      const done = await onSave({
        title: title.trim(),
        type,
        description: description.trim(),
        durationMinutes,
      })
      if (done === undefined) return
      setMessage({ text: done, isError: false })
    } catch (error) {
      setMessage({ text: explain(error), isError: true })
      if (error instanceof ApiError && error.status === 401) setAccount(null)
    }
    setIsSending(false)
  }

  const attributes = (name: keyof EventInfo) => ({
    id: `event-${name}`,
    'aria-invalid': problems[name] !== undefined,
    'aria-describedby': problems[name] && `event-${name}-problem`,
  })
  return (
    <form ref={formRef} className="account-form programme-form" noValidate onSubmit={submit}>
      <FormField id="event-title" label="Tên sự kiện" problem={problems.title}>
        <input
          {...attributes('title')}
          autoComplete="off"
          maxLength={MAX_TITLE}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </FormField>
      <div className="form-pair">
        <FormField id="event-type" label="Loại" problem={undefined}>
          <select
            {...attributes('type')}
            value={type}
            onChange={(event) => setType(event.target.value as EventInfo['type'])}
          >
            {Object.entries(TYPE_NAMES).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          id="event-durationMinutes"
          label="Thời lượng (phút)"
          problem={problems.durationMinutes}
        >
          <input
            {...attributes('durationMinutes')}
            inputMode="numeric"
            autoComplete="off"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </FormField>
      </div>
      <FormField id="event-description" label="Giới thiệu" problem={problems.description}>
        <textarea
          {...attributes('description')}
          rows={4}
          maxLength={MAX_DESCRIPTION}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </FormField>
      {message && <p role={message.isError ? 'alert' : 'status'}>{message.text}</p>}
      <button type="submit" className="primary" disabled={isSending}>
        {action}
      </button>
    </form>
  )
}
