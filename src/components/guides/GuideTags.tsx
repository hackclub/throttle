export function GuideTags({ tags }: { tags: string[] }) {
  return (
    <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag} className="rounded-md border border-line bg-mist px-2 py-0.5 text-xs font-medium">
          {tag}
        </li>
      ))}
    </ul>
  );
}
