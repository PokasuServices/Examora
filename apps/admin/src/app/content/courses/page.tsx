"use client";

import * as React from "react";
import Link from "next/link";
import { ApiError, useAuth } from "@examora/auth-client";
import type { Category, ContentStatus, Course } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { StatusBadge } from "@/components/status-badge";
import { formatMoney } from "@/lib/commerce-api";
import { useContentApi } from "@/lib/content-api";

const STATUS_FILTERS: (ContentStatus | "ALL")[] = ["ALL", "DRAFT", "PUBLISHED", "ARCHIVED"];

function CoursesContent() {
  const api = useContentApi();
  const { user } = useAuth();
  const canSetUp = user?.permissions.includes("courses:manage") ?? false;
  const [courses, setCourses] = React.useState<Course[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [filter, setFilter] = React.useState<ContentStatus | "ALL">("ALL");
  const [title, setTitle] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [examType, setExamType] = React.useState("");
  const [priceAmount, setPriceAmount] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    api
      .listCourses(filter === "ALL" ? undefined : { status: filter })
      .then((res) => setCourses(res.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    api
      .listCategories()
      .then((res) => setCategories(res.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      await api.createCourse({
        title,
        categoryId: categoryId || undefined,
        examType: examType || undefined,
        priceAmount: priceAmount ? Number(priceAmount) : undefined,
      });
      setTitle("");
      setExamType("");
      setPriceAmount("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create course");
    }
  }

  const categoryName = (id: string | null) =>
    id ? (categories.find((c) => c.id === id)?.name ?? "—") : "—";

  return (
    <main>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-neutral-800 dark:text-white/90">Courses</h1>
        {canSetUp ? (
          <Link href="/content/categories">
            <Button variant="secondary">Manage categories</Button>
          </Link>
        ) : null}
      </div>

      {canSetUp ? (
        <form
          onSubmit={create}
          className="mt-6 flex flex-wrap items-end gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">Course title</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              className="h-10 rounded-md border border-neutral-300 dark:border-neutral-700 px-3 text-sm"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">— none —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="examType">Exam type</Label>
            <Input id="examType" value={examType} onChange={(e) => setExamType(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="priceAmount">Price (INR, blank = free)</Label>
            <Input
              id="priceAmount"
              type="number"
              min="0"
              step="0.01"
              value={priceAmount}
              onChange={(e) => setPriceAmount(e.target.value)}
              className="w-32"
            />
          </div>
          <Button type="submit">Create course</Button>
        </form>
      ) : (
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
          Open a course to work on its subjects, topics and lessons. The admin creates courses.
        </p>
      )}
      <FieldError>{error}</FieldError>

      <div className="mt-6 flex gap-2">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`rounded-md px-3 py-1 text-sm ${
              filter === s
                ? "bg-primary-600 text-white"
                : "bg-neutral-100 dark:bg-white/5 text-neutral-700 dark:text-neutral-300"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <table className="table-stack w-full text-left text-sm">
          <thead className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-white/[0.03] text-neutral-700 dark:text-neutral-300">
            <tr>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Exam</th>
              {canSetUp ? <th className="px-4 py-3 font-medium">Price</th> : null}
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr
                key={course.id}
                className="border-b border-neutral-100 dark:border-neutral-800 last:border-0"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/content/courses/${course.id}`}
                    className="text-primary-600 dark:text-primary-400 hover:underline"
                  >
                    {course.title}
                  </Link>
                </td>
                <td className="px-4 py-3">{categoryName(course.categoryId)}</td>
                <td className="px-4 py-3">{course.examType ?? "—"}</td>
                {canSetUp ? (
                  <td className="px-4 py-3">
                    {course.priceAmount === null
                      ? "Free"
                      : formatMoney(course.priceAmount, course.priceCurrency)}
                  </td>
                ) : null}
                <td className="px-4 py-3">
                  <StatusBadge status={course.status} />
                </td>
              </tr>
            ))}
            {courses.length === 0 ? (
              <tr>
                <td
                  colSpan={canSetUp ? 5 : 4}
                  className="px-4 py-6 text-center text-neutral-500 dark:text-neutral-400"
                >
                  No courses.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function CoursesPage() {
  return (
    <RequirePermission permission="content:manage">
      <CoursesContent />
    </RequirePermission>
  );
}
