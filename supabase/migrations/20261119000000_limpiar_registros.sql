-- Esta migración borraba todos los lotes, pagos y tostiones (truncate) para empezar una prueba con la base vacía.
-- Se dejó sin efecto: si una base todavía no la tenía aplicada, el próximo «npx supabase db push» habría borrado
-- datos reales. En las bases donde ya corrió no cambia nada (Supabase no vuelve a correr una migración aplicada).
--
-- Para limpiar una base de prueba a propósito, correr a mano en el SQL Editor (NO SE PUEDE DESHACER):
--   truncate table public.tostion_lecturas, public.tostiones, public.pagos, public.lotes restart identity;
select 1;
