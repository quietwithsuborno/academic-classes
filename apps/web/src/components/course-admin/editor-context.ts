import { createContext, useContext } from "react";
import type { CourseForm } from "@/lib/course-editor/course-form";
import type { ActionResult, CourseSaver, EditorState, viewOf } from "@/lib/course-editor/course-saver";

/** G-23-এর সব অংশ একই কোর্স আর একই জমা হওয়ার ব্যবস্থা দেখে */
export type Editor = {
  saver: CourseSaver;
  state: EditorState;
  view: ReturnType<typeof viewOf>;
  edit: (change: Partial<CourseForm>) => void;
  can: {
    /** কোর্স চালান; false হলে Teacher, শুধু বর্ণনা আর সিলেবাস */
    manage: boolean;
    /** অধ্যায়, লেকচার বা খসড়া সরানো (`catalog.deleteCourses`) */
    remove: boolean;
  };
  /** কাজ না হলে কেন, মানুষের ভাষায়; হলে null */
  explain: (result: ActionResult) => string | null;
};

export const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("useEditor: outside of the course editor");
  return editor;
}
