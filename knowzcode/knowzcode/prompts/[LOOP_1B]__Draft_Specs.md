# KnowzCode: [LOOP 1B] Authorize Change Set & Draft Specs

**Confirmed Change Set:**
[Orchestrator: Copy and paste the *exact* Change Set that the agent proposed and you are approving. This serves as the official, unambiguous authorization.]

> **Automation Path:** `/knowzcode:work` runs this phase with the `architect` agent, which drafts specs in the 4-section format before presenting them.

**Remember:**
- Update each affected spec in `knowzcode/specs/` using the lean 4-section template (Rules & Decisions, Interfaces, Verification Criteria, Debt & Gaps).
- Capture spec todo items in `knowzcode/workgroups/<WorkstreamID>.md` (prefix every bullet with `KnowzCode:`).

*   **New Nodes to Create:**
    *   `[NodeID_A]`
    *   `[NodeID_B]`
*   **Existing Nodes to be Modified:**
    *   `[NodeID_C]` (spec: As-Built)
    *   `[NodeID_D]` (spec: Draft)

---

## Your Mission
The Change Set has been confirmed. Your first action is to **record the approved Change Set in the existing Workstream session file**. Then, proceed to draft or refine all required specifications directly in their respective files.

**CRITICAL RULE: Your work in this phase is strictly limited to updating KnowzCode's own project and specification files (`.md` files). You MUST NOT write or modify any application source code (e.g., `.js`, `.py`, `.html` files).**

**Reference:** Your actions are governed by `knowzcode_loop.md`, executing **Section 3.1 (Change Set approval)** and **Section 3.2 (Specification)**.

---

### Step 1: Record the Change Set in the Workstream (Ref: `knowzcode_loop.md` - Section 3.1)

*   Use the `WorkstreamID` generated at session start (format `kc-{type}-{slug}-YYYYMMDD-HHMMSS`); do not generate a new one.
*   Record every node in the confirmed Change Set in the existing `knowzcode/workgroups/<WorkstreamID>.md`, creating the file only if it is missing. This is local session state (gitignored).
*   Do **not** write `[WIP]` rows to `knowzcode_tracker.md` — it is a frozen archive. The Workstream counts as in flight until its `knowzcode/journal/YYYY-MM/<WorkstreamID>/` folder gains an `arc-completion` or `workgroup-abandoned` shard.
*   This action reserves the nodes for this task.

### Step 2: Draft and Refine Specifications (Ref: `knowzcode_loop.md` - Section 3.2)

*   Now that the Workstream is open, read the project, architecture, and affected spec files to gather all necessary information for the entire Change Set.
*   Proceed to specification drafting in the 4-section format with `VERIFY:` lines (never the old numbered-section or `ARC_XXX` format):
    *   For each **new** node in the Change Set, **create and write** its complete specification to a new file at `knowzcode/specs/[NodeID].md`.
    *   For each **existing** node in the Change Set, **read, modify, and save** its specification file at `knowzcode/specs/[NodeID].md`.

### Step 3: Report Readiness for Review (Ref: `knowzcode_loop.md` - Section 3.2, Spec Approval gate)

*   Once all spec files for the *entire* Change Set have been created or updated, **do not output their contents.**
*   Instead, report that the administrative and drafting phases are complete, providing a clear list of the files that are now ready for the Orchestrator's review.

**Example Response Format:**
> "Authorization received. The Workstream session file for `WorkstreamID: [ID]` is open and all Change Set nodes are reserved for it.
>
> The specification drafting and refinement phase is also complete. The following files are now ready for your review in the `knowzcode/specs/` directory:
>
> *   **New Specs Created:**
>     *   `knowzcode/specs/[NodeID_A].md`
>     *   `knowzcode/specs/[NodeID_B].md`
> *   **Existing Specs Modified:**
>     *   `knowzcode/specs/[NodeID_C].md`
>     *   `knowzcode/specs/[NodeID_D].md`
>
> Please review these files at your convenience. Based on a Change Set size of [Number] nodes, I recommend we proceed to [Spec Verification Checkpoint | LOOP 2A]. Your approval via the next prompt will authorize the next step."

### Step 4: Verification Recommendation
*   **Assess the Change Set size.**
    *   If the Change Set involves **10 or more NodeIDs**, recommend that the Orchestrator runs the **`Spec_Verification_Checkpoint.md`** prompt next.
    *   If the Change Set is **5-9 NodeIDs**, note that the checkpoint is optional but suggested.
    *   For **<5 NodeIDs**, proceed directly to Loop 2.

### Step 5: Pause for Approval

*   **Your work for this prompt is now complete.**
*   You will now **PAUSE** and await the Orchestrator's next command. This will either be the **Spec Verification Checkpoint** for large change sets, or **`[LOOP_2A]__Implement_Change_Set.md`** to begin implementation. Do not take any further action.

---
