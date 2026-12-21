import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { TagInput } from "./TagInput"

describe("TagInput", () => {
  it("adds tags with Enter and comma, and on leaving the field", async () => {
    renderTags([])
    const field = screen.getByRole("textbox", { name: "Tags" })
    await userEvent.type(field, "cats{Enter}funny,  dogs  ")
    await userEvent.tab()
    expect(tagNames()).toEqual(["cats", "funny", "dogs"])
    expect(field).toHaveValue("")
  })

  it("removes a tag with its button, and the last one with Backspace", async () => {
    renderTags(["a", "b", "c"])
    await userEvent.click(screen.getByRole("button", { name: "Remove tag b" }))
    expect(tagNames()).toEqual(["a", "c"])

    await userEvent.type(screen.getByRole("textbox", { name: "Tags" }), "{Backspace}")
    expect(tagNames()).toEqual(["a"])
  })

  it("explains rejected tags and keeps the text for correction", async () => {
    renderTags(["Cats"])
    const field = screen.getByRole("textbox", { name: "Tags" })
    await userEvent.type(field, "cats{Enter}")
    expect(screen.getByRole("alert")).toHaveTextContent('"cats" is already a tag.')
    expect(field).toHaveValue("cats")
    expect(field).toHaveAttribute("aria-invalid", "true")
  })
})

function renderTags(initial: string[]) {
  function Harness() {
    const [tags, setTags] = useState(initial)
    const [text, setText] = useState("")
    return <TagInput tags={tags} onChange={setTags} text={text} onTextChange={setText} />
  }
  return render(<Harness />)
}

function tagNames() {
  const list = screen.getByRole("list", { name: "Current tags" })
  return Array.from(list.querySelectorAll("li"), (item) => item.firstChild?.textContent)
}
