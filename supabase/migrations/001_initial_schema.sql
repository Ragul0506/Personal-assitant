create extension if not exists "pgcrypto";
create extension if not exists "vector";

create table if not exists public.projects (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now()
);

create table if not exists public.documents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    project_id uuid references public.projects(id) on delete set null,
    filename text not null,
    storage_path text not null,
    status text not null default 'processing' check (status in ('processing', 'completed', 'failed')),
    uploaded_at timestamptz not null default now()
);

create table if not exists public.segregated_items (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.documents(id) on delete cascade,
    project_id uuid not null references public.projects(id) on delete cascade,
    type text not null check (type in ('note', 'document', 'architecture_diagram')),
    content text not null,
    page_number int,
    embedding vector(384),
    created_at timestamptz not null default now()
);

create table if not exists public.todos (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    project_id uuid references public.projects(id) on delete set null,
    title text not null,
    description text,
    due_date timestamptz,
    priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
    completed boolean not null default false,
    created_at timestamptz not null default now()
);

create table if not exists public.images (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    project_id uuid references public.projects(id) on delete set null,
    storage_path text not null,
    filename text not null,
    uploaded_at timestamptz not null default now()
);

create table if not exists public.user_settings (
    user_id uuid primary key references auth.users(id) on delete cascade,
    theme text not null default 'dark' check (theme in ('light', 'dark', 'solarized', 'high-contrast')),
    clock_format text not null default '24h' check (clock_format in ('12h', '24h'))
);

create table if not exists public.tags (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now(),
    unique (user_id, name)
);

create table if not exists public.item_tags (
    tag_id uuid not null references public.tags(id) on delete cascade,
    item_id uuid not null,
    item_type text not null check (item_type in ('note', 'document', 'diagram')),
    created_at timestamptz not null default now(),
    primary key (tag_id, item_id, item_type)
);

create table if not exists public.versions (
    id uuid primary key default gen_random_uuid(),
    item_id uuid not null references public.segregated_items(id) on delete cascade,
    content text not null,
    "timestamp" timestamptz not null default now()
);

create index if not exists projects_user_id_idx on public.projects(user_id);
create index if not exists documents_user_id_idx on public.documents(user_id);
create index if not exists documents_project_id_idx on public.documents(project_id);
create index if not exists segregated_items_document_id_idx on public.segregated_items(document_id);
create index if not exists segregated_items_project_id_idx on public.segregated_items(project_id);
create index if not exists todos_user_id_idx on public.todos(user_id);
create index if not exists todos_project_id_idx on public.todos(project_id);
create index if not exists images_user_id_idx on public.images(user_id);
create index if not exists images_project_id_idx on public.images(project_id);
create index if not exists tags_user_id_idx on public.tags(user_id);
create index if not exists item_tags_tag_id_idx on public.item_tags(tag_id);
create index if not exists item_tags_item_id_idx on public.item_tags(item_id);
create index if not exists versions_item_id_idx on public.versions(item_id);

alter table public.projects enable row level security;
alter table public.documents enable row level security;
alter table public.segregated_items enable row level security;
alter table public.todos enable row level security;
alter table public.images enable row level security;
alter table public.user_settings enable row level security;
alter table public.tags enable row level security;
alter table public.item_tags enable row level security;
alter table public.versions enable row level security;

drop policy if exists "Users can select their own projects" on public.projects;
create policy "Users can select their own projects"
on public.projects
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own projects" on public.projects;
create policy "Users can insert their own projects"
on public.projects
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own projects" on public.projects;
create policy "Users can update their own projects"
on public.projects
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own projects" on public.projects;
create policy "Users can delete their own projects"
on public.projects
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can select their own documents" on public.documents;
create policy "Users can select their own documents"
on public.documents
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own documents" on public.documents;
create policy "Users can insert their own documents"
on public.documents
for insert
to authenticated
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = documents.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can update their own documents" on public.documents;
create policy "Users can update their own documents"
on public.documents
for update
to authenticated
using (auth.uid() = user_id)
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = documents.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can delete their own documents" on public.documents;
create policy "Users can delete their own documents"
on public.documents
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can select their own segregated items" on public.segregated_items;
create policy "Users can select their own segregated items"
on public.segregated_items
for select
to authenticated
using (
    exists (
        select 1
        from public.documents d
        where d.id = segregated_items.document_id
        and d.user_id = auth.uid()
    )
);

drop policy if exists "Users can insert their own segregated items" on public.segregated_items;
create policy "Users can insert their own segregated items"
on public.segregated_items
for insert
to authenticated
with check (
    exists (
        select 1
        from public.documents d
        join public.projects p on p.id = segregated_items.project_id
        where d.id = segregated_items.document_id
        and d.project_id = segregated_items.project_id
        and d.user_id = auth.uid()
        and p.user_id = auth.uid()
    )
);

drop policy if exists "Users can update their own segregated items" on public.segregated_items;
create policy "Users can update their own segregated items"
on public.segregated_items
for update
to authenticated
using (
    exists (
        select 1
        from public.documents d
        where d.id = segregated_items.document_id
        and d.user_id = auth.uid()
    )
)
with check (
    exists (
        select 1
        from public.documents d
        join public.projects p on p.id = segregated_items.project_id
        where d.id = segregated_items.document_id
        and d.project_id = segregated_items.project_id
        and d.user_id = auth.uid()
        and p.user_id = auth.uid()
    )
);

drop policy if exists "Users can delete their own segregated items" on public.segregated_items;
create policy "Users can delete their own segregated items"
on public.segregated_items
for delete
to authenticated
using (
    exists (
        select 1
        from public.documents d
        where d.id = segregated_items.document_id
        and d.user_id = auth.uid()
    )
);

drop policy if exists "Users can select their own todos" on public.todos;
create policy "Users can select their own todos"
on public.todos
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own todos" on public.todos;
create policy "Users can insert their own todos"
on public.todos
for insert
to authenticated
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = todos.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can update their own todos" on public.todos;
create policy "Users can update their own todos"
on public.todos
for update
to authenticated
using (auth.uid() = user_id)
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = todos.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can delete their own todos" on public.todos;
create policy "Users can delete their own todos"
on public.todos
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can select their own images" on public.images;
create policy "Users can select their own images"
on public.images
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own images" on public.images;
create policy "Users can insert their own images"
on public.images
for insert
to authenticated
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = images.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can update their own images" on public.images;
create policy "Users can update their own images"
on public.images
for update
to authenticated
using (auth.uid() = user_id)
with check (
    auth.uid() = user_id
    and (
        project_id is null
        or exists (
            select 1
            from public.projects p
            where p.id = images.project_id
            and p.user_id = auth.uid()
        )
    )
);

drop policy if exists "Users can delete their own images" on public.images;
create policy "Users can delete their own images"
on public.images
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can select their own settings" on public.user_settings;
create policy "Users can select their own settings"
on public.user_settings
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own settings" on public.user_settings;
create policy "Users can insert their own settings"
on public.user_settings
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own settings" on public.user_settings;
create policy "Users can update their own settings"
on public.user_settings
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can select their own tags" on public.tags;
create policy "Users can select their own tags"
on public.tags
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own tags" on public.tags;
create policy "Users can insert their own tags"
on public.tags
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own tags" on public.tags;
create policy "Users can update their own tags"
on public.tags
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own tags" on public.tags;
create policy "Users can delete their own tags"
on public.tags
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can select their own item tags" on public.item_tags;
create policy "Users can select their own item tags"
on public.item_tags
for select
to authenticated
using (
    exists (
        select 1
        from public.tags t
        where t.id = item_tags.tag_id
        and t.user_id = auth.uid()
    )
);

drop policy if exists "Users can insert their own item tags" on public.item_tags;
create policy "Users can insert their own item tags"
on public.item_tags
for insert
to authenticated
with check (
    exists (
        select 1
        from public.tags t
        where t.id = item_tags.tag_id
        and t.user_id = auth.uid()
    )
    and exists (
        select 1
        from public.segregated_items si
        join public.documents d on d.id = si.document_id
        where si.id = item_tags.item_id
        and d.user_id = auth.uid()
    )
);

drop policy if exists "Users can delete their own item tags" on public.item_tags;
create policy "Users can delete their own item tags"
on public.item_tags
for delete
to authenticated
using (
    exists (
        select 1
        from public.tags t
        where t.id = item_tags.tag_id
        and t.user_id = auth.uid()
    )
);

drop policy if exists "Users can select versions for their own items" on public.versions;
create policy "Users can select versions for their own items"
on public.versions
for select
to authenticated
using (
    exists (
        select 1
        from public.segregated_items si
        join public.documents d on d.id = si.document_id
        where si.id = versions.item_id
        and d.user_id = auth.uid()
    )
);

drop policy if exists "Users can insert versions for their own items" on public.versions;
create policy "Users can insert versions for their own items"
on public.versions
for insert
to authenticated
with check (
    exists (
        select 1
        from public.segregated_items si
        join public.documents d on d.id = si.document_id
        where si.id = versions.item_id
        and d.user_id = auth.uid()
    )
);

drop policy if exists "Users can delete versions for their own items" on public.versions;
create policy "Users can delete versions for their own items"
on public.versions
for delete
to authenticated
using (
    exists (
        select 1
        from public.segregated_items si
        join public.documents d on d.id = si.document_id
        where si.id = versions.item_id
        and d.user_id = auth.uid()
    )
);
