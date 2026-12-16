import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { UploadEntry } from "./upload-queue"
import { UploadSheet } from "./UploadSheet"

describe("UploadSheet", () => {
  // jsdom has no object URLs; the thumbnails only need a string and a matching revoke.
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:preview")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    Reflect.deleteProperty(URL, "createObjectURL")
    Reflect.deleteProperty(URL, "revokeObjectURL")
  })

  it("renders nothing without uploads", () => {
    const { container } = render(<UploadSheet entries={[]} onClearFinished={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("shows each upload's status, progress and error", () => {
    render(
      <UploadSheet
        entries={[
          entry("uploading.gif", { status: "uploading", progress: 0.42 }),
          entry("done.gif", { status: "uploaded", progress: 1 }),
          entry("bad.gif", { status: "failed", error: "Choose a valid GIF." }),
        ]}
        onClearFinished={vi.fn()}
      />,
    )

    expect(
      screen.getByRole("button", { name: /Uploads · 1 active · 1 failed/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: "Uploading uploading.gif" })).toHaveAttribute(
      "aria-valuenow",
      "42",
    )
    expect(screen.getByText("Uploaded")).toBeInTheDocument()
    expect(screen.getByText("Choose a valid GIF.")).toBeInTheDocument()
  })

  it("clears finished uploads on request, and disables the button when none are finished", async () => {
    const onClearFinished = vi.fn()
    const { rerender } = render(
      <UploadSheet
        entries={[entry("a.gif", { status: "uploaded" })]}
        onClearFinished={onClearFinished}
      />,
    )
    await userEvent.click(screen.getByRole("button", { name: "Clear finished" }))
    expect(onClearFinished).toHaveBeenCalled()

    rerender(
      <UploadSheet
        entries={[entry("b.gif", { status: "queued" })]}
        onClearFinished={onClearFinished}
      />,
    )
    expect(screen.getByRole("button", { name: "Clear finished" })).toBeDisabled()
  })

  it("previews each file and releases the preview when the row goes away", () => {
    const { rerender } = render(
      <UploadSheet entries={[entry("a.gif", { status: "queued" })]} onClearFinished={vi.fn()} />,
    )
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()

    rerender(<UploadSheet entries={[]} onClearFinished={vi.fn()} />)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview")
  })

  it("collapses and expands the list", async () => {
    render(
      <UploadSheet entries={[entry("a.gif", { status: "queued" })]} onClearFinished={vi.fn()} />,
    )
    const toggle = screen.getByRole("button", { name: /Uploads/ })

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("a.gif")).not.toBeInTheDocument()

    await userEvent.click(toggle)
    expect(screen.getByText("a.gif")).toBeInTheDocument()
  })
})

function entry(name: string, changes: Partial<UploadEntry>): UploadEntry {
  return {
    id: crypto.randomUUID(),
    file: new File([""], name, { type: "image/gif" }),
    status: "queued",
    progress: 0,
    ...changes,
  }
}
