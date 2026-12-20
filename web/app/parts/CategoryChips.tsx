interface CategoryChipsProps {
  label: string;
  categories: string[];
  selected: string;
  includeAll?: boolean;
  onSelect: (category: string) => void;
}

export function CategoryChips({ label, categories, selected, includeAll, onSelect }: CategoryChipsProps) {
  const options = includeAll ? ['', ...categories] : categories;
  return (
    <div class="views" role="group" aria-label={label}>
      {options.map((category) => (
        <button key={category} type="button" class="view-link" aria-pressed={category === selected} onClick={() => onSelect(category)}>
          {category === '' ? 'All categories' : category}
        </button>
      ))}
    </div>
  );
}
