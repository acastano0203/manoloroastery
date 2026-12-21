// Escrito a mano según supabase/migrations. Cuando el proyecto exista, regénéralo con:
// npx supabase gen types typescript --project-id <id> > src/types/database.ts
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      clientes: {
        Row: {
          id: string
          numero: number
          codigo: string
          user_id: string | null
          nombre: string
          celular: string
          factura: boolean
          tipo_doc: Database['public']['Enums']['tipo_documento']
          num_doc: string
          correo: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          nombre: string
          celular: string
          factura?: boolean
          tipo_doc?: Database['public']['Enums']['tipo_documento']
          num_doc?: string
          correo?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['clientes']['Insert']>
        Relationships: []
      }
      lotes: {
        Row: {
          id: string
          numero: number
          codigo: string
          user_id: string | null
          cliente_id: string | null
          fecha: string
          cliente: string
          celular: string
          factura: boolean
          tipo_doc: Database['public']['Enums']['tipo_documento']
          num_doc: string
          correo: string
          /** Solo registros viejos: los pagos nuevos van en la tabla pagos. */
          pago: Database['public']['Enums']['forma_pago'] | null
          proceso: Database['public']['Enums']['proceso_cafe']
          kilos: number
          gramos: number | null
          n340: number
          n500: number
          n2500: number
          precio_lb: number
          precio_340: number
          precio_500: number
          precio_2500: number
          estado: Database['public']['Enums']['estado_envio']
          enviado_at: string | null
          etapa: Database['public']['Enums']['etapa_lote']
          llegada: Database['public']['Enums']['llegada_cafe'] | null
          humedad_pct: number | null
          densidad_gl: number | null
          n_drip: number
          precio_drip: number
          gramos_tostado: number | null
          /** Parte molida si el lote va en grano y molido. Vacío: todo va como dice «presentacion». */
          gramos_molido: number | null
          /** Café tostado que sobró al empacar, en gramos. */
          gramos_sobrante: number | null
          /** Café en almendra que sobró de la trilla y no se tostó, en gramos. */
          gramos_sobrante_trilla: number | null
          almacenamiento: boolean
          almacen_dias: number | null
          almacen_gramos: number | null
          almacen_marcado: string | null
          almacen_foto: string | null
          almacen_unidad: 'g' | 'kg' | 'lb'
          reabierto_at: string | null
          siigo_factura_id: string | null
          siigo_factura: string | null
          siigo_venta_id: string | null
          siigo_venta: string | null
          siigo_venta_estado: 'Vigente' | 'Parcial' | 'Anulada' | null
          siigo_venta_saldo: number | null
          siigo_notas: string | null
          siigo_error: string | null
          siigo_bolsas: Array<{ codigo: string; nombre: string; cantidad: number; precio: number; tipo?: 'empaque' | 'cafe_tostado' }> | Partial<Record<'n340' | 'n500' | 'n2500' | 'nDrip', number>> | null
          /** Bolsas y drips de Siigo elegidos al recibir o empacar. */
          bolsas: Array<{ codigo: string; nombre: string; cantidad: number; precio: number; tipo?: 'empaque' | 'cafe_tostado' }>
          /** Descripción de cada etapa: { "Trillado": "..." }. */
          descripciones: Partial<Record<Database['public']['Enums']['etapa_lote'], string>>
          /** Cuándo llegó a cada etapa (ISO). La anota un trigger al cambiar de etapa. */
          fechas_etapas: Partial<Record<Database['public']['Enums']['etapa_lote'], string>>
          nivel_tueste: Database['public']['Enums']['nivel_tueste'] | null
          presentacion: Database['public']['Enums']['presentacion'] | null
          molienda: Database['public']['Enums']['molienda'] | null
          fecha_entrega_prometida: string | null
          foto_bascula_recepcion: string | null
          observaciones: string | null
          kilos_verde: number | null
          kilos_subproducto: number | null
          bolsas_cliente: boolean
          subproducto_entregado: boolean
          foto_bascula_entrega: string | null
          entregado_at: string | null
          /** Qué factura hace la contadora en Siigo. Vacío en los lotes de antes. */
          tipo_factura: 'FV-1' | 'FV-2' | null
          moneda: 'COP' | 'USD'
          /** Pesos por dólar (solo en USD). */
          tasa_cambio: number | null
          /** Tarifas de IVA vigentes al guardar. Vacío en los lotes de antes. */
          tarifas_iva: { torrefaccion?: number; empaque?: number; cafe_tostado?: number } | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          codigo?: string
          user_id?: string | null
          cliente_id?: string | null
          fecha?: string
          cliente: string
          celular: string
          factura?: boolean
          tipo_doc?: Database['public']['Enums']['tipo_documento']
          num_doc?: string
          correo?: string
          pago?: Database['public']['Enums']['forma_pago'] | null
          proceso: Database['public']['Enums']['proceso_cafe']
          kilos: number
          gramos?: number | null
          n340?: number
          n500?: number
          n2500?: number
          precio_lb: number
          precio_340: number
          precio_500: number
          precio_2500: number
          estado?: Database['public']['Enums']['estado_envio']
          enviado_at?: string | null
          etapa?: Database['public']['Enums']['etapa_lote']
          llegada?: Database['public']['Enums']['llegada_cafe'] | null
          humedad_pct?: number | null
          densidad_gl?: number | null
          n_drip?: number
          precio_drip?: number
          gramos_tostado?: number | null
          gramos_molido?: number | null
          gramos_sobrante?: number | null
          gramos_sobrante_trilla?: number | null
          almacenamiento?: boolean
          almacen_dias?: number | null
          almacen_gramos?: number | null
          almacen_marcado?: string | null
          almacen_foto?: string | null
          almacen_unidad?: 'g' | 'kg' | 'lb'
          reabierto_at?: string | null
          siigo_factura_id?: string | null
          siigo_factura?: string | null
          siigo_venta_id?: string | null
          siigo_venta?: string | null
          siigo_venta_estado?: 'Vigente' | 'Parcial' | 'Anulada' | null
          siigo_venta_saldo?: number | null
          siigo_notas?: string | null
          siigo_error?: string | null
          siigo_bolsas?: Array<{ codigo: string; nombre: string; cantidad: number; precio: number; tipo?: 'empaque' | 'cafe_tostado' }> | Partial<Record<'n340' | 'n500' | 'n2500' | 'nDrip', number>> | null
          bolsas?: Array<{ codigo: string; nombre: string; cantidad: number; precio: number; tipo?: 'empaque' | 'cafe_tostado' }>
          descripciones?: Partial<Record<Database['public']['Enums']['etapa_lote'], string>>
          fechas_etapas?: Partial<Record<Database['public']['Enums']['etapa_lote'], string>>
          nivel_tueste?: Database['public']['Enums']['nivel_tueste'] | null
          presentacion?: Database['public']['Enums']['presentacion'] | null
          molienda?: Database['public']['Enums']['molienda'] | null
          fecha_entrega_prometida?: string | null
          foto_bascula_recepcion?: string | null
          observaciones?: string | null
          kilos_verde?: number | null
          kilos_subproducto?: number | null
          bolsas_cliente?: boolean
          subproducto_entregado?: boolean
          foto_bascula_entrega?: string | null
          entregado_at?: string | null
          tipo_factura?: 'FV-1' | 'FV-2' | null
          moneda?: 'COP' | 'USD'
          tasa_cambio?: number | null
          tarifas_iva?: { torrefaccion?: number; empaque?: number; cafe_tostado?: number } | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['lotes']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'lotes_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
        ]
      }
      tostiones: {
        Row: {
          id: string
          lote_id: string
          user_id: string | null
          gramos_verde_entrada: number
          gramos_tostado_salida: number | null
          tiempo_total_min: number | null
          tiempo_desarrollo_min: number | null
          temp_carga_c: number | null
          archivo_curva: string | null
          foto_curva: string | null
          origen: 'manual' | 'automatica'
          iniciada_at: string | null
          aire_inicial: number | null
          llama_inicial: number | null
          /** Fin de secado (grano amarillo), en segundos desde la carga. */
          secado_seg: number | null
          crack_seg: number | null
          descarga_seg: number | null
          notas: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          lote_id: string
          user_id?: string | null
          gramos_verde_entrada: number
          gramos_tostado_salida?: number | null
          tiempo_total_min?: number | null
          tiempo_desarrollo_min?: number | null
          temp_carga_c?: number | null
          archivo_curva?: string | null
          foto_curva?: string | null
          origen?: 'manual' | 'automatica'
          iniciada_at?: string | null
          aire_inicial?: number | null
          llama_inicial?: number | null
          secado_seg?: number | null
          crack_seg?: number | null
          descarga_seg?: number | null
          notas?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['tostiones']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'tostiones_lote_id_fkey'
            columns: ['lote_id']
            isOneToOne: false
            referencedRelation: 'lotes'
            referencedColumns: ['id']
          },
        ]
      }
      pedidos: {
        Row: {
          id: string
          numero: number
          codigo: string
          cliente: string
          celular: string
          detalle: string
          para_cuando: string | null
          estado: 'Pendiente' | 'Despachado'
          despachado_at: string | null
          despachado_por: string | null
          created_at: string
          /** [{ tipo, gramos, presentacion, cantidad, precio }] */
          items: Json
          notas: string
          entrega: string
          /** Pesos. Default 15000 en los pedidos nuevos; 0 = no se cobra. */
          envio: number
          correo: string
          pago: '' | 'Efectivo' | 'Nequi' | 'Bancolombia' | 'Bold' | 'Crédito'
          factura: 'Normal' | 'Electrónica'
          doc_tipo: '' | 'CC' | 'NIT'
          doc_num: string
          razon_social: string
          remision_enviada_at: string | null
        }
        /** No se inserta directo: el cliente usa la función crear_pedido. */
        Insert: { estado?: 'Pendiente' | 'Despachado' }
        Update: { estado?: 'Pendiente' | 'Despachado' }
        Relationships: []
      }
      productos_catalogo: {
        Row: {
          slug: string
          nombre: string
          categoria: 'Tradicional' | 'Procesos especiales' | 'Varietales' | 'Tostiones'
          descripcion: string
          notas: string
          imagen: string
          /** { "340": 40000, "454": 38000 } */
          precios: Json
          activo: boolean
          orden: number
        }
        /** Los productos se agregan con una migración; la app solo cambia precios y si se muestran. */
        Insert: { precios?: Json; activo?: boolean }
        Update: { precios?: Json; activo?: boolean }
        Relationships: []
      }
      avisos_whatsapp: {
        Row: {
          unica: boolean
          activo: boolean
          celular: string | null
          apikey: string | null
          url_app: string | null
          ultimo_envio: string | null
          ultima_solicitud: number | null
          updated_at: string
        }
        Insert: { activo?: boolean; celular?: string | null; apikey?: string | null; url_app?: string | null }
        Update: { activo?: boolean; celular?: string | null; apikey?: string | null; url_app?: string | null }
        Relationships: []
      }
      roles: {
        Row: { id: string; nombre: string; administrador: boolean; created_at: string }
        Insert: { id?: string; nombre: string; administrador?: boolean; created_at?: string }
        Update: Partial<Database['public']['Tables']['roles']['Insert']>
        Relationships: []
      }
      rol_permisos: {
        Row: { rol_id: string; permiso: Database['public']['Enums']['permiso'] }
        Insert: { rol_id: string; permiso: Database['public']['Enums']['permiso'] }
        Update: Partial<Database['public']['Tables']['rol_permisos']['Insert']>
        Relationships: [
          { foreignKeyName: 'rol_permisos_rol_id_fkey'; columns: ['rol_id']; isOneToOne: false; referencedRelation: 'roles'; referencedColumns: ['id'] },
        ]
      }
      perfiles: {
        Row: { id: string; correo: string | null; nombre: string | null; rol_id: string | null; created_at: string }
        Insert: { id: string; correo?: string | null; nombre?: string | null; rol_id?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['perfiles']['Insert']>
        Relationships: [
          { foreignKeyName: 'perfiles_rol_id_fkey'; columns: ['rol_id']; isOneToOne: false; referencedRelation: 'roles'; referencedColumns: ['id'] },
        ]
      }
      tostion_lecturas: {
        Row: {
          id: string
          tostion_id: string
          segundo: number
          temp_grano: number | null
          temp_tambor: number | null
          aire: number | null
          llama: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tostion_id: string
          segundo: number
          temp_grano?: number | null
          temp_tambor?: number | null
          aire?: number | null
          llama?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['tostion_lecturas']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'tostion_lecturas_tostion_id_fkey'
            columns: ['tostion_id']
            isOneToOne: false
            referencedRelation: 'tostiones'
            referencedColumns: ['id']
          },
        ]
      }
      pagos: {
        Row: {
          id: string
          lote_id: string
          user_id: string | null
          fecha: string
          valor: number
          metodo: Database['public']['Enums']['forma_pago']
          created_at: string
        }
        Insert: {
          id?: string
          lote_id: string
          user_id?: string | null
          fecha?: string
          valor: number
          metodo: Database['public']['Enums']['forma_pago']
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['pagos']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'pagos_lote_id_fkey'
            columns: ['lote_id']
            isOneToOne: false
            referencedRelation: 'lotes'
            referencedColumns: ['id']
          },
        ]
      }
      caja_menor: {
        Row: {
          id: string
          tipo: 'Ingreso' | 'Gasto'
          fecha: string
          concepto: string
          valor: number
          metodo: 'Efectivo' | 'Nequi'
          /** De dónde entró solo el ingreso. */
          lote_id: string | null
          pedido_id: string | null
          editado: boolean
          eliminado_at: string | null
          user_id: string | null
          created_at: string
          updated_at: string
        }
        /** Los ingresos de lotes y pedidos los crean triggers; a mano solo van estos campos. */
        Insert: { tipo: 'Ingreso' | 'Gasto'; fecha?: string; concepto: string; valor: number; metodo: 'Efectivo' | 'Nequi' }
        Update: { fecha?: string; concepto?: string; valor?: number; metodo?: 'Efectivo' | 'Nequi'; eliminado_at?: string | null }
        Relationships: []
      }
      configuracion: {
        Row: {
          id: string
          unica: boolean
          precio_lb: number
          precio_340: number
          precio_500: number
          precio_2500: number
          precio_drip: number
          /** { tostado: { "340": 0, ... }, almendra: 0, bolsas: { "340": 0, ... } } */
          precios_pedido: Json
          /** ["Bourbon", "Castillo"] */
          variedades_pedido: Json
          siigo_usuario: string
          humedad_min: number
          humedad_max: number
          trilla_min: number
          trilla_max: number
          merma_min: number
          merma_max: number
          gas_por_bache: number | null
          stock_340: number | null
          stock_500: number | null
          stock_2500: number | null
          stock_drip: number | null
          siigo_cotizacion_id: number | null
          siigo_vendedor_id: number | null
          siigo_producto_tostion: string
          siigo_consumidor_final: string
          siigo_crear_clientes: boolean
          siigo_direccion: string
          siigo_departamento: string
          siigo_ciudad: string
          iva_torrefaccion: number
          iva_empaque: number
          iva_cafe_tostado: number
          siigo_iva19_id: number | null
          siigo_iva5_id: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          unica?: boolean
          stock_340?: number | null
          stock_500?: number | null
          stock_2500?: number | null
          stock_drip?: number | null
          siigo_cotizacion_id?: number | null
          siigo_vendedor_id?: number | null
          siigo_producto_tostion?: string
          siigo_consumidor_final?: string
          siigo_crear_clientes?: boolean
          precios_pedido?: Json
          variedades_pedido?: Json
          siigo_direccion?: string
          siigo_departamento?: string
          siigo_ciudad?: string
          iva_torrefaccion?: number
          iva_empaque?: number
          iva_cafe_tostado?: number
          siigo_iva19_id?: number | null
          siigo_iva5_id?: number | null
          precio_lb?: number
          precio_340?: number
          precio_500?: number
          precio_2500?: number
          precio_drip?: number
          siigo_usuario?: string
          humedad_min?: number
          humedad_max?: number
          trilla_min?: number
          trilla_max?: number
          merma_min?: number
          merma_max?: number
          gas_por_bache?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['configuracion']['Insert']>
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      eliminar_lote_enviado: { Args: { p_id: string }; Returns: undefined }
      eliminar_usuario: { Args: { p_id: string }; Returns: undefined }
      crear_pedido: {
        Args: { p_cliente: string; p_celular: string; p_detalle: string; p_para_cuando?: string | null; p_items?: Json; p_notas?: string; p_entrega?: string; p_cobro?: Json }
        Returns: string
      }
      opciones_pedido: { Args: Record<string, never>; Returns: Json }
      editar_pedido: {
        Args: { p_id: string; p_cliente: string; p_celular: string; p_detalle: string; p_para_cuando: string | null; p_items: Json; p_notas: string; p_entrega?: string; p_cobro?: Json }
        Returns: undefined
      }
      probar_aviso_whatsapp: { Args: Record<string, never>; Returns: number }
      respuesta_aviso_whatsapp: {
        Args: Record<string, never>
        Returns: Array<{ enviado_at: string | null; codigo: number | null; respuesta: string | null }>
      }
    }
    Enums: {
      /** No es un enum de Postgres: es el check de rol_permisos.permiso. */
      permiso: 'tablero' | 'nuevo_lote' | 'curvas' | 'historial' | 'clientes' | 'configuracion' | 'reportes' | 'administracion' | 'pedidos' | 'caja'
      tipo_documento: 'CC' | 'NIT'
      forma_pago: 'Efectivo' | 'Nequi' | 'Bancolombia' | 'Bold' | 'Crédito'
      proceso_cafe: 'Pergamino' | 'Natural' | 'Honey' | 'Cofermentado' | 'En almendra (en verde)'
      estado_envio: 'Pendiente' | 'Enviando' | 'Enviado' | 'Error'
      etapa_lote: 'Recibido' | 'Trillado' | 'Tostado' | 'Empacado' | 'Entregado'
      llegada_cafe: 'Pergamino' | 'Verde'
      nivel_tueste: 'Claro' | 'Medio' | 'Oscuro'
      presentacion: 'Grano' | 'Molido'
      molienda: 'Fino' | 'Medio' | 'Grueso'
    }
    CompositeTypes: { [_ in never]: never }
  }
}
