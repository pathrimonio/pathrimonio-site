import React from 'react';
import Icon from '../ui/Icon';

export default function InterfaceMockupPreview({ 
  image, 
  images = [],
  placeholderType, 
  title, 
  onImageClick,
  aspectRatio = 'desktop',
  onNextImage,
  onPrevImage,
  activeIndex: controlledIndex,
  disableZoomBanner = false
}) {
  const isPhone = aspectRatio === 'phone';
  const isTablet = aspectRatio === 'tablet';

  const imageList = React.useMemo(() => {
    if (Array.isArray(images) && images.length > 0) {
      return images;
    }
    return image ? [image] : [];
  }, [images, image]);

  const [internalIndex, setInternalIndex] = React.useState(0);
  const activeIndex = typeof controlledIndex === 'number' ? controlledIndex : internalIndex;

  const currentDisplayImage = imageList[activeIndex] || imageList[0] || image;
  const hasMultiple = imageList.length > 1;

  const handlePrev = (e) => {
    e.stopPropagation();
    if (onPrevImage) {
      onPrevImage();
    } else {
      setInternalIndex(prev => (prev - 1 + imageList.length) % imageList.length);
    }
  };

  const handleNext = (e) => {
    e.stopPropagation();
    if (onNextImage) {
      onNextImage();
    } else {
      setInternalIndex(prev => (prev + 1) % imageList.length);
    }
  };

  // If an uploaded image or image URL is available
  if (currentDisplayImage) {
    return (
      <div 
        onClick={onImageClick}
        className={`relative group/img cursor-pointer rounded-xl overflow-hidden border border-outline-variant/80 bg-surface-container-lowest flex items-center justify-center p-2 min-h-[200px] ${
          isPhone ? 'max-w-[300px] mx-auto max-h-[560px]' : isTablet ? 'max-w-[460px] mx-auto max-h-[420px]' : 'max-h-[360px]'
        }`}
        title="Clic para ampliar imagen"
      >
        <img 
          src={currentDisplayImage} 
          alt={title} 
          className={`w-auto max-w-full object-contain rounded-lg transition-transform duration-300 group-hover/img:scale-[1.01] ${
            isPhone ? 'max-h-[540px]' : isTablet ? 'max-h-[400px]' : 'max-h-[340px]'
          }`}
        />

        {/* Counter badge if multiple images */}
        {hasMultiple && (
          <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/75 text-ink font-mono text-xs font-bold flex items-center gap-1 border border-rule-strong z-10 pointer-events-none">
            <Icon name="photo_library" className="text-caption text-primary" />
            <span>{activeIndex + 1} / {imageList.length}</span>
          </div>
        )}

        {/* Floating navigation chevrons for multiple images */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-ink flex items-center justify-center border border-rule-strong transition opacity-0 group-hover/img:opacity-100 z-10 cursor-pointer"
              title="Pantalla anterior"
            >
              <Icon name="chevron_left" className="text-[18px]" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-ink flex items-center justify-center border border-rule-strong transition opacity-0 group-hover/img:opacity-100 z-10 cursor-pointer"
              title="Siguiente pantalla"
            >
              <Icon name="chevron_right" className="text-[18px]" />
            </button>
          </>
        )}

        {/* Hover zoom banner */}
        {!disableZoomBanner && (
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-2 pointer-events-none">
            <span className="px-3 py-1.5 rounded-lg bg-surface-container-high/90 text-ink font-space text-xs font-semibold flex items-center gap-1.5">
              <Icon name="zoom_in" className="text-[16px] text-primary" />
              <span>Ampliar Imagen</span>
            </span>
          </div>
        )}
      </div>
    );
  }

  // Realistic UI Mockups based on placeholder type
  return (
    <div 
      onClick={onImageClick}
      className={`relative group/mockup cursor-pointer rounded-xl overflow-hidden border border-outline-variant/80 bg-ground p-4 flex flex-col gap-3 min-h-[220px] transition hover:border-primary/50 shadow-inner ${
        isPhone ? 'max-w-[340px] mx-auto' : isTablet ? 'max-w-[520px] mx-auto' : ''
      }`}
      title="Clic para ver o cambiar imagen de la interfaz"
    >
      {/* Device / Browser Window Header */}
      <div className="flex items-center justify-between border-b border-rule pb-2.5 -mx-4 px-4 -mt-4 pt-3 bg-surface-container-lowest/80">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-error/70"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-warn/70"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-ok/70"></span>
          <span className="ml-2 font-mono text-xs text-on-surface-variant truncate max-w-[200px]">
            {title || 'app.pathrimonio.site/screen'}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded bg-primary/10 border border-primary/20 text-primary font-mono text-xs uppercase tracking-wider">
          Mockup Visual UI
        </span>
      </div>

      {/* Screen Specific Mockup Bodies */}

      {/* 4. DASHBOARD (Ventas, Ingresos, Egresos, Alertas) */}
      {placeholderType === 'dashboard' && (
        <div className="flex flex-col gap-3 pt-1">
          {/* Top Metric Cards */}
          <div className={`grid grid-cols-2 gap-2 ${isPhone ? '' : 'sm:grid-cols-4'}`}>
            <div className="p-2.5 rounded-lg bg-surface-container border border-outline-variant/40 flex flex-col gap-0.5">
              <span className="text-xs text-on-surface-variant font-space uppercase">Ventas Hoy</span>
              <span className="text-sm font-bold font-mono text-ok">$12,450</span>
              <span className="text-xs text-ok flex items-center gap-0.5">▲ +14% vs ayer</span>
            </div>
            <div className="p-2.5 rounded-lg bg-surface-container border border-outline-variant/40 flex flex-col gap-0.5">
              <span className="text-xs text-on-surface-variant font-space uppercase">Ingresos Mes</span>
              <span className="text-sm font-bold font-mono text-primary">$84,200</span>
              <span className="text-xs text-primary flex items-center gap-0.5">▲ +8.2%</span>
            </div>
            <div className="p-2.5 rounded-lg bg-surface-container border border-outline-variant/40 flex flex-col gap-0.5">
              <span className="text-xs text-on-surface-variant font-space uppercase">Egresos</span>
              <span className="text-sm font-bold font-mono text-ink">$29,150</span>
              <span className="text-xs text-on-surface-variant">Estable</span>
            </div>
            <div className="p-2.5 rounded-lg bg-error/10 border border-error/30 flex flex-col gap-0.5">
              <span className="text-xs text-error font-space uppercase font-semibold">Alertas Inventario</span>
              <span className="text-sm font-bold font-mono text-error">3 Críticas</span>
              <span className="text-xs text-error">Stock &lt; 5 unidades</span>
            </div>
          </div>

          {/* Quick Actions & Live Chart Mockup */}
          <div className={`grid grid-cols-1 gap-2 ${isPhone ? '' : 'sm:grid-cols-3'}`}>
            <div className="sm:col-span-2 p-3 rounded-lg bg-surface-container border border-outline-variant/40 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-space text-ink">
                <span className="font-semibold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                  Flujo de Caja en Tiempo Real
                </span>
                <span className="text-xs text-on-surface-variant font-mono">20 Nov, 2026</span>
              </div>
              {/* Graphic bars mockup */}
              <div className="h-16 flex items-end gap-1.5 pt-2 px-1">
                <div className="flex-1 bg-primary/40 rounded-t h-[45%] hover:bg-primary transition"></div>
                <div className="flex-1 bg-primary/50 rounded-t h-[60%] hover:bg-primary transition"></div>
                <div className="flex-1 bg-primary/40 rounded-t h-[35%] hover:bg-primary transition"></div>
                <div className="flex-1 bg-primary/60 rounded-t h-[75%] hover:bg-primary transition"></div>
                <div className="flex-1 bg-primary/70 rounded-t h-[85%] hover:bg-primary transition"></div>
                <div className="flex-1 bg-primary rounded-t h-[100%]"></div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-surface-container border border-outline-variant/40 flex flex-col gap-1.5 justify-between">
              <span className="text-xs font-space text-on-surface-variant uppercase font-semibold">Accesos Rápidos</span>
              <div className="flex flex-col gap-1 text-xs font-space">
                <button className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-ink text-left flex items-center justify-between">
                  <span>+ Nueva Venta</span>
                  <span className="text-primary font-mono font-bold">+</span>
                </button>
                <button className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant text-ink text-left flex items-center justify-between">
                  <span>Descargar Balance</span>
                  <Icon name="download" className="text-caption text-primary" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. LOGIN & AUTENTICACIÓN */}
      {placeholderType === 'login' && (
        <div className="flex items-center justify-center py-4">
          <div className="w-full max-w-xs p-4 rounded-xl bg-surface-container border border-outline-variant flex flex-col gap-2.5">
            <div className="flex items-center gap-2 pb-1 border-b border-outline-variant/60">
              <img src="/assets/images/logo.png" alt="Pathrimonio" className="w-5 h-5 object-contain" />
              <span className="font-space font-bold text-xs text-ink">PATH<span className="text-primary">RIMONIO</span></span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant font-space">Correo Institucional</span>
              <div className="h-7 px-2 bg-surface-container-lowest border border-outline-variant rounded flex items-center text-xs text-ink font-mono">
                admin@pathrimonio.org
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant font-space">Contraseña</span>
              <div className="h-7 px-2 bg-surface-container-lowest border border-outline-variant rounded flex items-center text-xs text-ink font-mono tracking-widest">
                ••••••••••••
              </div>
            </div>
            <div className="h-7 rounded bg-primary text-on-primary font-space text-xs font-bold flex items-center justify-center uppercase tracking-wider mt-1">
              Iniciar Sesión
            </div>
          </div>
        </div>
      )}

      {/* 2. ONBOARDING & BIENVENIDA */}
      {placeholderType === 'onboarding' && (
        <div className="flex flex-col items-center justify-center py-4 text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
            <Icon name="route" className="text-[28px]" />
          </div>
          <div className="flex flex-col gap-1 max-w-sm">
            <span className="font-space font-bold text-sm text-ink">Divide Metas Grandes en Pasos Claros</span>
            <span className="text-xs text-on-surface-variant font-jakarta">
              Aprende a registrar tus objetivos diarios sin frustración ni sobrecarga.
            </span>
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <span className="w-6 h-1.5 rounded-full bg-primary"></span>
            <span className="w-2 h-1.5 rounded-full bg-surface-container-highest"></span>
            <span className="w-2 h-1.5 rounded-full bg-surface-container-highest"></span>
          </div>
        </div>
      )}

      {/* 3. REGISTRO DE META */}
      {placeholderType === 'goal_create' && (
        <div className="p-3 rounded-lg bg-surface-container border border-outline-variant/60 flex flex-col gap-2 max-w-md mx-auto w-full">
          <span className="font-space text-xs font-bold text-ink flex items-center gap-1.5">
            <Icon name="flag" className="text-primary text-[16px]" />
            Formulario: Nueva Gran Meta
          </span>
          <div className="h-7 px-2.5 bg-surface-container-lowest border border-outline-variant rounded flex items-center text-xs text-ink">
            Meta: Lanzar Aplicación en Google Play Store
          </div>
          <div className="flex items-center gap-1.5 text-xs font-space text-on-surface-variant">
            <span className="px-2 py-0.5 rounded bg-primary/20 text-primary border border-primary/30">Tecnología</span>
            <span className="px-2 py-0.5 rounded bg-surface-container-highest text-ink">Fecha: 30 Dic 2026</span>
          </div>
        </div>
      )}

      {/* 5. ROADMAP DE PASOS */}
      {placeholderType === 'steps_roadmap' && (
        <div className="p-3 rounded-lg bg-surface-container border border-outline-variant/60 flex flex-col gap-2 max-w-md mx-auto w-full">
          <div className="flex items-center justify-between text-xs font-space border-b border-outline-variant/50 pb-2">
            <span className="text-ink font-bold">Ruta Crítica: Lanzamiento Pathway</span>
            <span className="text-primary font-mono font-bold">75% Completado</span>
          </div>
          <div className="flex flex-col gap-1.5 pl-3 border-l-2 border-primary/40 text-xs font-jakarta">
            <div className="flex items-center gap-2 text-ink">
              <span className="w-3 h-3 rounded-full bg-ok text-amber-on flex items-center justify-center text-xs font-bold">✓</span>
              <span>1. Diseñar Wireframes y Arquitectura</span>
            </div>
            <div className="flex items-center gap-2 text-ink">
              <span className="w-3 h-3 rounded-full bg-ok text-amber-on flex items-center justify-center text-xs font-bold">✓</span>
              <span>2. Implementar Base de Datos Offline</span>
            </div>
            <div className="flex items-center gap-2 text-primary font-medium">
              <span className="w-3 h-3 rounded-full bg-primary animate-pulse"></span>
              <span>3. Aprobación en Play Store (En Curso)</span>
            </div>
          </div>
        </div>
      )}

      {/* 6. BITÁCORA */}
      {placeholderType === 'journal' && (
        <div className="p-3 rounded-lg bg-surface-container border border-outline-variant/60 flex flex-col gap-2 max-w-md mx-auto w-full">
          <div className="flex items-center justify-between text-xs font-space border-b border-outline-variant/50 pb-1.5">
            <span className="text-ink font-bold">Bitácora Diaria</span>
            <span className="text-on-surface-variant text-xs">20 Nov, 2026 • 23:40</span>
          </div>
          <p className="text-xs text-ink italic font-jakarta">
            "Hoy se formalizaron las interfaces contractuales para coordinar con el cliente..."
          </p>
          <div className="flex items-center gap-2 text-xs font-space text-on-surface-variant pt-1 border-t border-outline-variant/30">
            <span>Ánimo: 🔥 Enfoque Máximo</span>
            <span>•</span>
            <span>3 Hábitos Cumplidos</span>
          </div>
        </div>
      )}

      {/* Hover action banner */}
      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/mockup:opacity-100 transition-opacity flex items-center justify-center gap-2 pointer-events-none">
        <span className="px-3 py-1.5 rounded-lg bg-surface-container-high/95 text-ink font-space text-xs font-semibold flex items-center gap-1.5 border border-outline-variant">
          <Icon name="image" className="text-[16px] text-primary" />
          <span>Ver / Reemplazar Imagen de Interfaz</span>
        </span>
      </div>
    </div>
  );
}
