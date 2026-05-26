import { describe, expect, it } from "vitest";
import { CODING_ASSISTANTS } from "../../components/sidebar/constants";
import { assistantLogoSrc } from "../assistantLogos";
import { computeAssistantOrder, mergeAssistantProviders } from "../assistantProvidersResolve";

describe("built-in assistant providers", () => {
  it("registers Cline with the kanban launch command and icon", () => {
    const cline = CODING_ASSISTANTS.find((assistant) => assistant.id === "cline");

    expect(cline).toMatchObject({
      id: "cline",
      name: "Cline",
      command: "cline",
      prependArgs: ["kanban"],
      yoloFlag: null,
      modelFlag: null,
    });
    expect(assistantLogoSrc.cline).toContain("data:image/svg+xml");
    expect(assistantLogoSrc.cline).toContain("%23fff");
    expect(assistantLogoSrc.cline).not.toContain("lobehub.com");
  });

  it("includes Cline in default order and merged assistants", () => {
    const settings = {
      hiddenBuiltinIds: [],
      customs: [],
      order: [],
    };

    expect(computeAssistantOrder(settings)).toContain("cline");
    expect(mergeAssistantProviders(settings).map((assistant) => assistant.id)).toContain("cline");
  });
});
