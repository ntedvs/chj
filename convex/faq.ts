import { v } from "convex/values"
import { mutation, query } from "./_generated/server"

const configuredKey = "faqConfigured"

const defaultFaqItems = [
  { question: "Caretaker", answer: "Jamie Pace" },
  { question: "Phone", answer: "434-996-6699" },
  { question: "Email", answer: "james.pace7@icloud.com" },
  { question: "Key", answer: "The key is in the barn." },
  { question: "Pool gate", answer: "Make sure the pool gate is latched closed." },
]

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (identity === null) {
      return []
    }

    const items = await ctx.db.query("faqItems").withIndex("by_order").take(100)
    if (items.length === 0) {
      const configured = await ctx.db
        .query("settings")
        .withIndex("by_key", (q) => q.eq("key", configuredKey))
        .unique()
      if (configured?.value === true) {
        return []
      }

      return defaultFaqItems.map((item, index) => ({
        ...item,
        _id: null,
        order: index,
      }))
    }

    return items
  },
})

export const saveAll = mutation({
  args: {
    items: v.array(
      v.object({
        answer: v.string(),
        question: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (identity === null) {
      throw new Error("Not authenticated")
    }

    const existing = await ctx.db.query("faqItems").withIndex("by_order").take(100)
    for (const item of existing) {
      await ctx.db.delete(item._id)
    }

    const configured = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", configuredKey))
      .unique()
    if (configured === null) {
      await ctx.db.insert("settings", { key: configuredKey, value: true })
    } else {
      await ctx.db.patch(configured._id, { value: true })
    }

    for (const [order, item] of args.items.entries()) {
      const question = item.question.trim()
      const answer = item.answer.trim()
      if (question === "" && answer === "") {
        continue
      }

      await ctx.db.insert("faqItems", { answer, order, question })
    }
  },
})
