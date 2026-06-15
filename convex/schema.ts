import { authTables } from "@convex-dev/auth/server"
import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export default defineSchema({
  ...authTables,
  stays: defineTable({
    date: v.string(),
    guestName: v.string(),
    notes: v.optional(v.string()),
  })
    .index("by_date", ["date"])
    .index("by_guestName_and_date", ["guestName", "date"]),
  faqItems: defineTable({
    answer: v.string(),
    order: v.number(),
    question: v.string(),
  }).index("by_order", ["order"]),
  settings: defineTable({
    key: v.string(),
    value: v.boolean(),
  }).index("by_key", ["key"]),
})
