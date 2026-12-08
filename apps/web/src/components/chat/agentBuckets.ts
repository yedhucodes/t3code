import type { ModelSelection, ProjectId } from "@t3tools/contracts";
import {
  DEFAULT_AGENT_BUCKETS,
  type AgentBucket,
  type ServerSettings,
} from "@t3tools/contracts/settings";

export function resolveEffectiveAgentBuckets(
  settings: Pick<ServerSettings, "agentBuckets" | "projectSettingsOverrides"> | null | undefined,
  projectId?: ProjectId | null,
): readonly AgentBucket[] {
  if (!settings) return DEFAULT_AGENT_BUCKETS;
  const projectOverride =
    projectId !== undefined && projectId !== null
      ? settings.projectSettingsOverrides[projectId]?.agentBuckets
      : undefined;
  if (projectOverride && projectOverride.length > 0) return projectOverride;
  return settings.agentBuckets.length > 0 ? settings.agentBuckets : DEFAULT_AGENT_BUCKETS;
}

export function assignModelToBucket(
  buckets: readonly AgentBucket[],
  bucketId: string,
  modelSelection: ModelSelection,
): AgentBucket[] {
  return buckets.map((bucket) => (bucket.id === bucketId ? { ...bucket, modelSelection } : bucket));
}

export function clearBucketModel(buckets: readonly AgentBucket[], bucketId: string): AgentBucket[] {
  return buckets.map((bucket) =>
    bucket.id === bucketId ? { ...bucket, modelSelection: null } : bucket,
  );
}

function slugifyBucketId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "custom";
}

export function addCustomBucket(
  buckets: readonly AgentBucket[],
  name: string,
  description?: string,
): AgentBucket[] {
  const trimmedName = name.trim();
  if (!trimmedName) return [...buckets];

  const baseId = slugifyBucketId(trimmedName);
  const existingIds = new Set(buckets.map((bucket) => bucket.id));
  let candidateId = baseId;
  let suffix = 2;
  while (existingIds.has(candidateId)) {
    candidateId = `${baseId}-${suffix}`;
    suffix += 1;
  }

  const trimmedDescription = description?.trim();
  const nextBucket: AgentBucket = {
    id: candidateId,
    name: trimmedName,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    builtIn: false,
    modelSelection: null,
  };
  return [...buckets, nextBucket];
}

export function removeCustomBucket(
  buckets: readonly AgentBucket[],
  bucketId: string,
): AgentBucket[] {
  return buckets.filter((bucket) => bucket.id !== bucketId || bucket.builtIn === true);
}

export function findMatchingBucket(
  buckets: readonly AgentBucket[],
  selection: Pick<ModelSelection, "instanceId" | "model"> | null | undefined,
): AgentBucket | null {
  if (!selection) return null;
  return (
    buckets.find(
      (bucket) =>
        bucket.modelSelection !== null &&
        bucket.modelSelection.instanceId === selection.instanceId &&
        bucket.modelSelection.model === selection.model,
    ) ?? null
  );
}
