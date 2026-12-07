import { Construction } from 'lucide-react';

export function ModuleStubPage({ title, phase, description }) {
  return (
    <div className="max-w-2xl mx-auto mt-8 bg-white rounded-xl border border-slate-200 p-8 text-center">
      <div className="h-12 w-12 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center mx-auto mb-4">
        <Construction className="h-6 w-6" />
      </div>
      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 mb-2">
        {phase}
      </span>
      <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      <p className="text-sm text-slate-500 mt-2">{description}</p>
    </div>
  );
}
