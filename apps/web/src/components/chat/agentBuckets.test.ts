import { ProjectId, ProviderInstanceId } from "@t3tools/contracts";
import { DEFAULT_AGENT_BUCKETS } from "@t3tools/contracts/settings";
import { describe, expect, it } from "vite-plus/test";

import {
  addCustomBucket,
  assignModelToBucket,
  clearBucketModel,
  findMatchingBucket,
  removeCustomBucket,
  resolveEffectiveAgentBuckets,
} from "./agentBuckets";

const claudeSelection = {
  instanceId: ProviderInstanceId.make("claude-default"),
  model: "claude-sonnet-4-6",
};

const codexSelection = {
  instanceId: ProviderInstanceId.make("codex-default"),
  model: "gpt-5.4",
};

describe("agentBuckets", () => {
  it("falls back to default buckets when settings are missing or empty", () => {
    expect(resolveEffectiveAgentBuckets(null)).toEqual(DEFAULT_AGENT_BUCKETS);
    expect(
      resolveEffectiveAgentBuckets({ agentBuckets: [], projectSettingsOverrides: {} }),
    ).toEqual(DEFAULT_AGENT_BUCKETS);
  });

  it("prefers project override buckets when configured", () => {
    const projectId = ProjectId.make("proj-1");
    const overrideBuckets = assignModelToBucket(DEFAULT_AGENT_BUCKETS, "coding", codexSelection);
    const resolved = resolveEffectiveAgentBuckets(
      {
        agentBuckets: DEFAULT_AGENT_BUCKETS,
        projectSettingsOverrides: {
          [projectId]: { agentBuckets: overrideBuckets },
        },
      },
      projectId,
    );
    expect(resolved.find((b) => b.id === "coding")?.modelSelection).toEqual(codexSelection);
  });

  it("assigns, clears, and matches models across buckets", () => {
    const withPlanning = assignModelToBucket(DEFAULT_AGENT_BUCKETS, "planning", claudeSelection);
    const withCoding = assignModelToBucket(withPlanning, "coding", codexSelection);

    expect(findMatchingBucket(withCoding, claudeSelection)?.id).toBe("planning");
    expect(findMatchingBucket(withCoding, codexSelection)?.id).toBe("coding");

    const cleared = clearBucketModel(withCoding, "planning");
    expect(findMatchingBucket(cleared, claudeSelection)).toBeNull();
  });

  it("adds unique custom buckets and protects built-in buckets from removal", () => {
    const withCustom = addCustomBucket(DEFAULT_AGENT_BUCKETS, "Security Review");
    expect(withCustom).toHaveLength(5);
    expect(withCustom[4]).toMatchObject({
      id: "security-review",
      name: "Security Review",
      builtIn: false,
      modelSelection: null,
    });

    const withDuplicate = addCustomBucket(withCustom, "Security Review");
    expect(withDuplicate[5]?.id).toBe("security-review-2");

    const afterRemoveBuiltIn = removeCustomBucket(withDuplicate, "planning");
    expect(afterRemoveBuiltIn.some((b) => b.id === "planning")).toBe(true);

    const afterRemoveCustom = removeCustomBucket(afterRemoveBuiltIn, "security-review");
    expect(afterRemoveCustom.some((b) => b.id === "security-review")).toBe(false);
  });
});
