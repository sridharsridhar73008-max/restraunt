-- Idempotent migration to ensure Tables 9-12 exist on existing deployments
insert into public.tables (table_number, label, zone, capacity, pos_x, pos_y)
values
  (9,  'Table 9',  'Patio',  6, 3, 3),
  (10, 'Table 10', 'Patio',  2, 1, 4),
  (11, 'Table 11', 'Lounge', 6, 2, 4),
  (12, 'Table 12', 'Lounge', 8, 3, 4)
on conflict (table_number) do nothing;
