import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { EnvironmentId, ModelSelection, ProviderInstanceId } from "@t3tools/contracts";
import type { AgentBucket } from "@t3tools/contracts/settings";
import { useGT } from "gt-react";
import { GripVerticalIcon, LayersIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";

import { useEnvironmentSettings, useUpdateEnvironmentSettings } from "~/hooks/useSettings";
import { cn } from "~/lib/utils";
import type { AppModelOption } from "../../modelSelection";
import type { ProviderInstanceEntry } from "../../providerInstances";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  addCustomBucket,
  assignModelToBucket,
  clearBucketModel,
  findMatchingBucket,
  removeCustomBucket,
  resolveEffectiveAgentBuckets,
} from "./agentBuckets";
import { ComposerControl } from "./ComposerControl";
import { useComposerMenuProps } from "./composerEventScope";

interface DraggableModelItem {
  readonly id: string;
  readonly selection: ModelSelection;
  readonly label: string;
  readonly providerLabel: string;
}

function modelDragId(instanceId: ProviderInstanceId, model: string): string {
  return `model:${instanceId}\u0000${model}`;
}

function bucketDropId(bucketId: string): string {
  return `bucket:${bucketId}`;
}

function DraggableModelCard({
  item,
  focusedBucketId,
  onQuickAssign,
}: {
  readonly item: DraggableModelItem;
  readonly focusedBucketId: string | null;
  readonly onQuickAssign: (selection: ModelSelection) => void;
}) {
  const gt = useGT();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
    data: item,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group flex items-center justify-between gap-1.5 rounded-md border bg-card px-2 py-1.5 text-xs transition-colors",
        isDragging ? "opacity-40" : "hover:border-accent-foreground/30 hover:bg-accent/40",
      )}
    >
      <button
        type="button"
        {...listeners}
        {...attributes}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-1.5 text-left active:cursor-grabbing"
      >
        <GripVerticalIcon className="size-3 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{item.label}</span>
        <span className="shrink-0 text-2xs text-muted-foreground">{item.providerLabel}</span>
      </button>
      {focusedBucketId ? (
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              onClick={() => onQuickAssign(item.selection)}
              aria-label={gt`Assign ${item.label} to selected bucket`}
              className="rounded p-0.5 text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100"
            />
          }
          label={gt`Assign to selected bucket`}
        >
          <PlusIcon className="size-3" />
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
}

function DroppableBucketCard({
  bucket,
  isSelectedForAssign,
  isActiveInChat,
  modelLabel,
  providerLabel,
  onSelectForAssign,
  onUseBucket,
  onClearModel,
  onRemoveCustom,
}: {
  readonly bucket: AgentBucket;
  readonly isSelectedForAssign: boolean;
  readonly isActiveInChat: boolean;
  readonly modelLabel: string | null;
  readonly providerLabel: string | null;
  readonly onSelectForAssign: () => void;
  readonly onUseBucket: () => void;
  readonly onClearModel: () => void;
  readonly onRemoveCustom: () => void;
}) {
  const gt = useGT();
  const { setNodeRef, isOver } = useDroppable({
    id: bucketDropId(bucket.id),
    data: { bucketId: bucket.id },
  });

  return (
    <div
      ref={setNodeRef}
      data-testid={`agent-bucket-${bucket.id}`}
      onClick={onSelectForAssign}
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border p-2 transition-colors",
        isOver
          ? "border-primary bg-primary/10 ring-1 ring-primary"
          : isSelectedForAssign
            ? "border-accent-foreground/40 bg-accent/30"
            : "bg-card/60 hover:border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-foreground">{bucket.name}</span>
            {isActiveInChat ? (
              <span className="rounded bg-primary/15 px-1 py-0.25 text-2xs font-medium text-primary">
                {gt`Active`}
              </span>
            ) : null}
          </div>
          {bucket.description ? (
            <p className="truncate text-2xs text-muted-foreground">{bucket.description}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {bucket.modelSelection ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onUseBucket();
              }}
              className="rounded bg-accent px-1.5 py-0.5 text-2xs font-medium text-accent-foreground hover:bg-accent/80"
            >
              {gt`Use`}
            </button>
          ) : null}
          {!bucket.builtIn ? (
            <SharedTooltipTrigger
              render={
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onRemoveCustom();
                  }}
                  aria-label={gt`Remove ${bucket.name} bucket`}
                  className="rounded p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                />
              }
              label={gt`Remove bucket`}
            >
              <Trash2Icon className="size-3" />
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>

      {bucket.modelSelection ? (
        <div className="flex items-center justify-between gap-1.5 rounded border bg-background/80 px-2 py-1 text-xs">
          <span className="min-w-0 flex-1 truncate font-mono text-2xs text-foreground">
            {modelLabel ?? bucket.modelSelection.model}
            {providerLabel ? ` · ${providerLabel}` : ""}
          </span>
          <SharedTooltipTrigger
            render={
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onClearModel();
                }}
                aria-label={gt`Clear model from ${bucket.name}`}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              />
            }
            label={gt`Clear model`}
          >
            <XIcon className="size-3" />
          </SharedTooltipTrigger>
        </div>
      ) : (
        <div className="rounded border border-dashed px-2 py-1.5 text-center text-2xs text-muted-foreground">
          {gt`Drop a model here`}
        </div>
      )}
    </div>
  );
}

export function AgentBucketsPopover({
  environmentId,
  providerInstanceEntries,
  modelOptionsByInstance,
  selectedModelSelection,
  onProviderModelSelect,
  size = "sm",
  disabled = false,
}: {
  readonly environmentId: EnvironmentId;
  readonly providerInstanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  readonly selectedModelSelection: ModelSelection;
  readonly onProviderModelSelect: (
    instanceId: ProviderInstanceId,
    model: string,
    options?: { focusComposer?: boolean },
  ) => void;
  readonly size?: "sm" | "xs";
  readonly disabled?: boolean;
}) {
  const gt = useGT();
  const composerFloatingLayerProps = useComposerMenuProps();
  const [open, setOpen] = useState(false);
  const [focusedBucketId, setFocusedBucketId] = useState<string | null>("planning");
  const [newBucketName, setNewBucketName] = useState("");
  const [activeDragItem, setActiveDragItem] = useState<DraggableModelItem | null>(null);

  const settings = useEnvironmentSettings(environmentId);
  const updateSettings = useUpdateEnvironmentSettings(environmentId);
  const buckets = resolveEffectiveAgentBuckets(settings);
  const activeBucket = findMatchingBucket(buckets, selectedModelSelection);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const modelItems: DraggableModelItem[] = [];
  const modelMetaByKey = new Map<string, { label: string; providerLabel: string }>();

  for (const entry of providerInstanceEntries) {
    if (!entry.enabled) continue;
    const options = modelOptionsByInstance.get(entry.instanceId) ?? [];
    for (const option of options) {
      const id = modelDragId(entry.instanceId, option.slug);
      const item: DraggableModelItem = {
        id,
        selection: { instanceId: entry.instanceId, model: option.slug },
        label: option.name,
        providerLabel: entry.displayName,
      };
      modelItems.push(item);
      modelMetaByKey.set(`${entry.instanceId}\u0000${option.slug}`, {
        label: option.name,
        providerLabel: entry.displayName,
      });
    }
  }

  const persistBuckets = (nextBuckets: AgentBucket[]) => {
    void updateSettings({ agentBuckets: nextBuckets });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const item = event.active.data.current as DraggableModelItem | undefined;
    setActiveDragItem(item ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragItem(null);
    const overData = event.over?.data.current as { bucketId?: string } | undefined;
    const dragItem = event.active.data.current as DraggableModelItem | undefined;
    if (!overData?.bucketId || !dragItem) return;
    setFocusedBucketId(overData.bucketId);
    persistBuckets(assignModelToBucket(buckets, overData.bucketId, dragItem.selection));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <ComposerControl
            type="button"
            size={size}
            disabled={disabled}
            data-testid="agent-buckets-trigger"
            aria-label={gt`Agent buckets`}
          />
        }
      >
        <LayersIcon className="size-3.5 shrink-0" />
        <span data-composer-control-label className="truncate">
          {activeBucket ? activeBucket.name : gt`Buckets`}
        </span>
      </PopoverTrigger>
      <PopoverPopup
        side="top"
        align="start"
        padding="compact"
        className="w-[34rem] max-w-[calc(100vw-2rem)]"
        {...composerFloatingLayerProps}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 border-b pb-2">
            <div>
              <h3 className="text-xs font-semibold text-foreground">{gt`Agent Buckets`}</h3>
              <p className="text-2xs text-muted-foreground">
                {gt`Drag models into role buckets, then click Use to switch in chat.`}
              </p>
            </div>
          </div>

          <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
                <div className="text-2xs font-medium text-muted-foreground">
                  {gt`Available models`}
                </div>
                {modelItems.length === 0 ? (
                  <p className="py-4 text-center text-2xs text-muted-foreground">
                    {gt`No enabled models available.`}
                  </p>
                ) : (
                  modelItems.map((item) => (
                    <DraggableModelCard
                      key={item.id}
                      item={item}
                      focusedBucketId={focusedBucketId}
                      onQuickAssign={(selection) => {
                        if (!focusedBucketId) return;
                        persistBuckets(assignModelToBucket(buckets, focusedBucketId, selection));
                      }}
                    />
                  ))
                )}
              </div>

              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
                <div className="text-2xs font-medium text-muted-foreground">{gt`Role buckets`}</div>
                {buckets.map((bucket) => {
                  const meta = bucket.modelSelection
                    ? modelMetaByKey.get(
                        `${bucket.modelSelection.instanceId}\u0000${bucket.modelSelection.model}`,
                      )
                    : undefined;
                  return (
                    <DroppableBucketCard
                      key={bucket.id}
                      bucket={bucket}
                      isSelectedForAssign={focusedBucketId === bucket.id}
                      isActiveInChat={activeBucket?.id === bucket.id}
                      modelLabel={meta?.label ?? null}
                      providerLabel={meta?.providerLabel ?? null}
                      onSelectForAssign={() => setFocusedBucketId(bucket.id)}
                      onUseBucket={() => {
                        if (!bucket.modelSelection) return;
                        onProviderModelSelect(
                          bucket.modelSelection.instanceId,
                          bucket.modelSelection.model,
                          { focusComposer: true },
                        );
                        setOpen(false);
                      }}
                      onClearModel={() => persistBuckets(clearBucketModel(buckets, bucket.id))}
                      onRemoveCustom={() => persistBuckets(removeCustomBucket(buckets, bucket.id))}
                    />
                  );
                })}
              </div>
            </div>

            <DragOverlay>
              {activeDragItem ? (
                <div className="flex items-center gap-1.5 rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
                  <GripVerticalIcon className="size-3 text-muted-foreground" />
                  <span className="font-medium text-foreground">{activeDragItem.label}</span>
                  <span className="text-2xs text-muted-foreground">
                    {activeDragItem.providerLabel}
                  </span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = newBucketName.trim();
              if (!trimmed) return;
              const next = addCustomBucket(buckets, trimmed);
              persistBuckets(next);
              setFocusedBucketId(next.at(-1)?.id ?? null);
              setNewBucketName("");
            }}
            className="flex items-center gap-1.5 border-t pt-2"
          >
            <input
              type="text"
              value={newBucketName}
              onChange={(event) => setNewBucketName(event.target.value)}
              placeholder={gt`Add custom bucket (e.g. Docs, Security)…`}
              className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-xs outline-none placeholder:text-muted-foreground focus:border-ring"
            />
            <button
              type="submit"
              disabled={!newBucketName.trim()}
              className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:bg-accent/80 disabled:opacity-40"
            >
              <PlusIcon className="size-3" />
              <span>{gt`Add`}</span>
            </button>
          </form>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
