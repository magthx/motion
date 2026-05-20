// QueueForm — dynamic expanding URL inputs powered by react-hook-form
// and useFieldArray.
//
// Auto-expand: when the last field's URL has been probed (a queue item
// exists), a new empty field is appended so there's always one empty
// input waiting at the bottom.

import { useForm, useFieldArray, Controller } from "react-hook-form";
import { useEffect, useCallback } from "react";
import { QueueRow } from "./QueueRow";
import type { UseQueueReturn } from "../hooks/useQueue";

interface FormValues {
  urls: { value: string }[];
}

interface Props {
  queue: UseQueueReturn;
}

export function QueueForm({ queue }: Props) {
  const { control } = useForm<FormValues>({
    defaultValues: { urls: [{ value: "" }] },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "urls",
  });

  // ── Auto-expand ────────────────────────────────────────────────────────
  // When the last field has a queue item (meaning a URL was probed),
  // append a new empty field so there's always a trailing input.
  const lastFieldId = fields[fields.length - 1]?.id;
  const lastFieldHasItem = lastFieldId
    ? !!queue.getItem(lastFieldId)
    : false;

  useEffect(() => {
    if (lastFieldHasItem) {
      append({ value: "" }, { shouldFocus: true });
    }
  }, [lastFieldHasItem, append]);

  // ── Safety: always keep ≥ 1 field ──────────────────────────────────────
  useEffect(() => {
    if (fields.length === 0) {
      append({ value: "" });
    }
  }, [fields.length, append]);

  // ── Remove handler ─────────────────────────────────────────────────────
  const handleRemove = useCallback(
    (index: number, fieldId: string) => {
      queue.removeItem(fieldId);
      remove(index);
    },
    [queue, remove],
  );

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2.5">
      {fields.map((field, index) => {
        const item = queue.getItem(field.id);
        const isLast = index === fields.length - 1;

        // Show × on every card except the trailing empty input.
        const canRemove = !isLast || !!item;

        return (
          <Controller
            key={field.id}
            control={control}
            name={`urls.${index}.value` as const}
            render={({ field: { value, onChange, ref } }) => (
              <QueueRow
                inputRef={ref}
                inputValue={value}
                onInputChange={onChange}
                item={item}
                canRemove={canRemove}
                onRemove={() => handleRemove(index, field.id)}
                onProbe={(url) => queue.probeUrl(field.id, url)}
                onSelectHeight={(h) =>
                  queue.selectHeight(field.id, h)
                }
                onRetry={() => queue.retryItem(field.id)}
                queueRunning={queue.isRunning}
              />
            )}
          />
        );
      })}
    </div>
  );
}
