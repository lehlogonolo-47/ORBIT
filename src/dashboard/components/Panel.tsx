import type { ReactNode } from 'react';

interface PanelProps {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ eyebrow, title, description, action, children, className = '' }: PanelProps) {
  return (
    <section className={`dashboard-panel ${className}`}>
      <header className="panel-header">
        <div>
          <p className="panel-eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          {description && <p className="panel-description">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
