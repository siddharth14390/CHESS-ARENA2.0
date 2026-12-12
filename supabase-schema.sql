
-- =========================================
-- CHESS ARENA 3.0 DATABASE
-- =========================================

create extension if not exists pgcrypto;

-- 1. CHESS ROOMS TABLE

create table if not exists public.chess_rooms (
    id uuid primary key default gen_random_uuid(),

    code text unique not null,

    white_id uuid not null
        references auth.users(id)
        on delete cascade,

    black_id uuid
        references auth.users(id)
        on delete set null,

    fen text not null,

    pgn text not null default '',

    status text not null default 'waiting'
        check (status in ('waiting', 'playing', 'finished')),

    created_at timestamptz not null default now(),

    updated_at timestamptz not null default now()
);


-- 2. ENABLE ROW LEVEL SECURITY

alter table public.chess_rooms
enable row level security;


-- 3. READ POLICY
-- Signed-in users can find waiting rooms
-- and read rooms they participate in.

drop policy if exists "read chess rooms"
on public.chess_rooms;

create policy "read chess rooms"
on public.chess_rooms
for select
to authenticated
using (
    status = 'waiting'
    or auth.uid() = white_id
    or auth.uid() = black_id
);


-- 4. CREATE ROOM POLICY

drop policy if exists "create chess rooms"
on public.chess_rooms;

create policy "create chess rooms"
on public.chess_rooms
for insert
to authenticated
with check (
    auth.uid() = white_id
    and black_id is null
    and status = 'waiting'
);


-- 5. UPDATE ROOM POLICY

drop policy if exists "update chess rooms"
on public.chess_rooms;

create policy "update chess rooms"
on public.chess_rooms
for update
to authenticated
using (
    auth.uid() = white_id
    or auth.uid() = black_id
    or (
        black_id is null
        and status = 'waiting'
    )
)
with check (
    auth.uid() = white_id
    or auth.uid() = black_id
);


-- 6. DELETE ROOM POLICY

drop policy if exists "delete chess rooms"
on public.chess_rooms;

create policy "delete chess rooms"
on public.chess_rooms
for delete
to authenticated
using (
    auth.uid() = white_id
);


-- 7. UPDATED_AT TRIGGER

create or replace function public.update_chess_room_timestamp()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists chess_room_updated_at
on public.chess_rooms;

create trigger chess_room_updated_at
before update on public.chess_rooms
for each row
execute function public.update_chess_room_timestamp();


-- 8. ENABLE REALTIME

do $$
begin
    alter publication supabase_realtime
    add table public.chess_rooms;
exception
    when duplicate_object then null;
end;
$$;


-- =========================================
-- DATABASE SETUP COMPLETE
-- =========================================
