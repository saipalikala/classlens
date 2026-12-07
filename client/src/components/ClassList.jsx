/** Classes this browser has opened before. */
export default function ClassList({ title, path, classes }) {
  if (classes.length === 0) return null;
  return (
    <section className="mt-12">
      <h2 className="text-[13px] font-medium text-stone-500">{title}</h2>
      <ul className="mt-2 divide-y divide-stone-200 border-y border-stone-200">
        {classes.map((c) => (
          <li key={c.code}>
            <a href={`#/${path}/${c.code}`} className="flex items-center justify-between gap-4 py-3 text-[15px] hover:text-stone-600">
              <span className="truncate">{c.name}</span>
              <span className="font-mono text-[13px] text-stone-500">{c.code}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
