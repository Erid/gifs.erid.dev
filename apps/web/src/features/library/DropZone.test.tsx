import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DropZone } from "./DropZone"

describe("DropZone", () => {
  it("shows the drop indicator while files hover and hides it when they leave", () => {
    render(<DropZone onFiles={vi.fn()}>content</DropZone>)
    const zone = screen.getByText("content")

    fireEvent.dragEnter(zone, { dataTransfer: fileTransfer([]) })
    expect(screen.getByRole("status")).toHaveTextContent("Drop GIFs to upload")

    fireEvent.dragLeave(zone, { dataTransfer: fileTransfer([]) })
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("ignores drags that carry no files, such as selected text", () => {
    render(<DropZone onFiles={vi.fn()}>content</DropZone>)
    fireEvent.dragEnter(screen.getByText("content"), { dataTransfer: { types: ["text/plain"] } })
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("passes dropped files on and hides the indicator", () => {
    const onFiles = vi.fn()
    render(<DropZone onFiles={onFiles}>content</DropZone>)
    const zone = screen.getByText("content")
    const files = [new File(["a"], "a.gif"), new File(["b"], "b.gif")]

    fireEvent.dragEnter(zone, { dataTransfer: fileTransfer(files) })
    fireEvent.drop(zone, { dataTransfer: fileTransfer(files) })

    expect(onFiles).toHaveBeenCalledWith(files)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })
})

function fileTransfer(files: File[]) {
  return { types: ["Files"], files, dropEffect: "none" }
}
