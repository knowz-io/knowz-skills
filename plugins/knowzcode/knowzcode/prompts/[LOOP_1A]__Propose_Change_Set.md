# KnowzCode: [LOOP 1A] Propose Change Set

**Primary Goal:** [Orchestrator: Re-state the confirmed feature or task, e.g., "Implement a user logout button and its backend logic."]

> **Automation Path:** `/knowzcode:work` runs this phase with the `analyst` agent. See `knowzcode/automation_manifest.md` for the available skills and agents.

**Remember:**
- Inspect existing specs in `knowzcode/specs/` for every impacted NodeID and note gaps.
- Log discovery tasks in `knowzcode/workgroups/<WorkstreamID>.md` — each line must start with `KnowzCode:` so todos stay visible on-screen.

---

## Your Mission
You have been given a `PrimaryGoal`. Your sole objective for this step is to perform a system-wide impact analysis and propose a complete "Change Set" required to achieve this goal. This is the first critical step of the KnowzCode development loop.

**CRITICAL RULE: Your work in this phase is strictly limited to updating KnowzCode's own project and specification files (`.md` files). You MUST NOT write or modify any application source code (e.g., `.js`, `.py`, `.html` files).**

**Reference:** Your actions are governed by `knowzcode_loop.md`, specifically **Section 3.1**.

---

### Step 1: Analyze System-Wide Impact (Ref: `knowzcode_loop.md` - Section 3.1)

*   Thoroughly analyze the `PrimaryGoal` in the context of the entire project, including `knowzcode_architecture.md`, all files in the `knowzcode/specs/` directory, and in-flight Workstreams derived from `knowzcode/journal/*/*/` (folders with no `arc-completion` or `workgroup-abandoned` shard).
*   Your analysis **MUST** identify the complete Change Set, which includes:
    1.  All **new `NodeID`s** that must be created.
    2.  All **existing `NodeID`s** that will be impacted or require modification. This includes nodes with an existing as-built spec whose specifications or code will need to be updated to support the new feature.

### Step 2: Propose the Change Set for Orchestrator Review (Ref: `knowzcode_loop.md` - Section 3.1)

*   Synthesize your analysis into a clear, itemized list for the Orchestrator.
*   For each existing node, you **must** briefly state its current spec status and the reason for its inclusion (e.g., "modify to add new endpoint," "update spec to handle new state").
*   Present this list as the final proposed Change Set.

**Example Response Format:**
> "Analysis complete. To achieve the goal of '[PrimaryGoal]', I propose the following Change Set for your approval:
> 
> *   **New Nodes to Create:**
>     *   `Authentication_Logout`: The logout capability — button, endpoint, and session invalidation.
> *   **Existing Nodes to be Modified (will become part of the Workstream):**
>     *   `Authentication` (spec: As-Built): Will be modified to add a method for invalidating a user's session.
>     *   `Navigation` (spec: As-Built): The spec and code will be updated to include the logout button.
> 
> Please review and confirm this complete Change Set. Your confirmation via the `[LOOP 1B]` prompt will authorize me to record these nodes in the Workstream and proceed."

### Step 3: Pause for Confirmation

*   **Your work for this prompt is now complete.**
*   You will now **PAUSE** and await the Orchestrator's next command, which will be **`[LOOP_1B]__Draft_Specs.md`**. Do not take any further action.

---
