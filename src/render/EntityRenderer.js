/**
 * EntityRenderer.js
 * 
 * Renderizador de entidades del juego (Pokémon, items) sobre el mapa.
 * Solo dibuja entidades que están en tiles actualmente visibles (FOV).
 * 
 * Para Pokémon:
 * - Sprite o placeholder centrado en el tile
 * - Barra de HP encima (verde → amarillo → rojo según %)
 * - Indicador de aliado (borde azul) o enemigo (borde rojo)
 * 
 * Para Items:
 * - Orbe/icono coloreado según tipo de item
 * - Animación de rebote sutil
 */

import { SpriteManager } from './SpriteManager.js';

/** Colores de la barra de HP según porcentaje */
const HP_COLORES = {
  alto: '#2ecc71',      // Verde - HP > 50%
  medio: '#f1c40f',     // Amarillo - HP 25-50%
  bajo: '#e74c3c',      // Rojo - HP < 25%
  fondo: 'rgba(0, 0, 0, 0.6)',  // Fondo de la barra
};

/** Dimensiones de la barra de HP (relativas al tamaño del tile) */
const HP_BAR = {
  anchoPorcentaje: 0.8,   // 80% del ancho del tile
  altoPx: 3,              // Alto en píxeles
  offsetY: 2,             // Separación desde el borde superior del tile
};

/** Colores para indicadores de equipo */
const INDICADOR_ALIADO = 'rgba(52, 152, 219, 0.7)';   // Azul
const INDICADOR_ENEMIGO = 'rgba(231, 76, 60, 0.5)';   // Rojo

/** Colores de orbes de items según tipo */
const ITEM_COLORES = {
  pocion: '#e74c3c',     // Rojo
  baya: '#2ecc71',       // Verde
  semilla: '#f1c40f',    // Amarillo
  orbe: '#3498db',       // Azul
  tm: '#9b59b6',         // Púrpura
  default: '#95a5a6',    // Gris
};

/** Velocidad y amplitud de la animación de rebote de items */
const REBOTE_VELOCIDAD = 0.005;
const REBOTE_AMPLITUD = 2; // píxeles

export class EntityRenderer {
  /**
   * Crea el renderizador de entidades.
   * 
   * @param {SpriteManager} spriteManager - Gestor de sprites para cargar/dibujar imágenes
   * @param {import('../core/EventBus.js').EventBus} [eventBus=null] - Bus de eventos para efectos visuales
   */
  constructor(spriteManager, eventBus = null) {
    /** @type {SpriteManager} */
    this.spriteManager = spriteManager;
    /** @type {import('../core/EventBus.js').EventBus} */
    this.eventBus = eventBus;

    /** Timestamp para animaciones */
    this._tiempo = 0;
    this._lastTime = 0;

    /** Listas y mapas de efectos visuales activos */
    this.floatingTexts = [];
    this.damageFlashes = new Map();
    this.alertAnimations = new Map();

    /** Offscreen canvas reusable para parpadeos de daño en canvas */
    this.offscreenCanvas = null;
    this.offscreenCtx = null;

    // Suscribirse a eventos si el bus está disponible
    if (this.eventBus) {
      this.eventBus.on('damage_dealt', (data) => this.handleDamageDealt(data));
      this.eventBus.on('enemy_alerted', (data) => this.handleEnemyAlerted(data));
    }
  }

  /**
   * Inicializa el canvas offscreen reusable de forma perezosa
   * @private
   */
  _initOffscreenCanvas() {
    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCtx = this.offscreenCanvas.getContext('2d');
    }
  }

  /**
   * Maneja el evento de daño infligido para iniciar textos flotantes y parpadeo
   */
  handleDamageDealt({ attackerId, defenderId, damage, effectiveness, isCritical }) {
    if (window.game && window.game.entityManager) {
      const pos = window.game.entityManager.getComponent(defenderId, 'position');
      if (pos) {
        const offsetX = (Math.random() - 0.5) * 0.2;
        let text = `-${damage}`;
        let color = '#e74c3c'; // Rojo por defecto

        if (isCritical) {
          text = `¡CRÍTICO! -${damage}`;
          color = '#f39c12'; // Naranja
        } else if (effectiveness > 1) {
          text = `¡EFICAZ! -${damage}`;
          color = '#f1c40f'; // Amarillo
        } else if (effectiveness < 1 && effectiveness > 0) {
          text = `¡POCO EFICAZ! -${damage}`;
          color = '#95a5a6'; // Gris
        } else if (effectiveness === 0) {
          text = `¡SIN EFECTO!`;
          color = '#7f8c8d';
        }

        this.floatingTexts.push({
          x: pos.x + 0.5 + offsetX,
          y: pos.y - 0.2,
          text,
          color,
          isCritical,
          life: 1000, // Duración de 1s
          maxLife: 1000
        });
      }

      // Activar parpadeo de daño para la entidad
      this.damageFlashes.set(defenderId, 250); // 250ms de parpadeo
    }
  }

  /**
   * Maneja el evento de alerta de enemigo para reproducir animación de pop-up
   */
  handleEnemyAlerted({ entityId }) {
    this.alertAnimations.set(entityId, {
      life: 800, // 800ms
      maxLife: 800
    });
  }

  /**
   * Renderiza todas las entidades visibles en el mapa.
   * Solo dibuja entidades cuyo tile tiene visibilidad = 2 (actualmente visible).
   * 
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas 2D
   * @param {Object} entityManager - Gestor de entidades con método getEntities()
   * @param {import('./Camera.js').Camera} camera - Cámara/viewport actual
   * @param {import('../map/TileMap.js').TileMap} tileMap - Mapa de tiles para comprobar visibilidad
   */
  render(ctx, entityManager, camera, tileMap) {
    const now = performance.now();
    const dt = this._lastTime ? now - this._lastTime : 0;
    this._lastTime = now;
    this._tiempo = now;

    // Actualizar posiciones y tiempos de textos flotantes
    this.floatingTexts = this.floatingTexts.filter(item => {
      item.life -= dt;
      item.y -= (dt / 1000) * 0.6; // Flotan hacia arriba (0.6 tiles por segundo)
      return item.life > 0;
    });

    // Actualizar parpadeos de daño
    for (const [entityId, life] of this.damageFlashes.entries()) {
      const newLife = life - dt;
      if (newLife <= 0) {
        this.damageFlashes.delete(entityId);
      } else {
        this.damageFlashes.set(entityId, newLife);
      }
    }

    // Actualizar alertas pop-up
    for (const [entityId, anim] of this.alertAnimations.entries()) {
      anim.life -= dt;
      if (anim.life <= 0) {
        this.alertAnimations.delete(entityId);
      }
    }

    // Verificar que el entityManager existe y tiene el método correcto
    if (!entityManager || typeof entityManager.getEntitiesWithComponents !== 'function') {
      return;
    }

    const entidades = entityManager.getEntitiesWithComponents('position');

    for (const entityId of entidades) {
      const pos = entityManager.getComponent(entityId, 'position');
      
      // Solo dibujar entidades en tiles actualmente visibles
      if (tileMap.getVisibility(pos.x, pos.y) !== 2) continue;

      // Solo dibujar entidades dentro del viewport de la cámara
      if (!camera.isVisible(pos.x, pos.y)) continue;

      // Elegir método de renderizado según tipo de entidad
      if (entityManager.hasComponent(entityId, 'pokemonInfo')) {
        this._dibujarPokemon(ctx, entityId, entityManager, camera, pos);
      } else if (entityManager.hasComponent(entityId, 'itemDrop')) {
        this._dibujarItem(ctx, entityId, entityManager, camera, pos);
      }
    }

    // Dibuja los textos flotantes en pantalla
    this._renderFloatingTexts(ctx, camera);
  }

  /**
   * Dibuja un Pokémon en el mapa con su sprite, barra de HP e indicador de equipo.
   * 
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas
   * @param {number} entityId - ID de la entidad
   * @param {Object} entityManager - Gestor de entidades ECS
   * @param {import('./Camera.js').Camera} camera - Cámara actual
   * @param {Object} pos - Componente de posición {x, y}
   * @private
   */
  _dibujarPokemon(ctx, entityId, entityManager, camera, pos) {
    const tileSize = camera.tileSize;
    const screenPos = camera.worldToScreen(pos.x, pos.y);
    const sx = screenPos.x;
    const sy = screenPos.y;

    const pokemonInfo = entityManager.getComponent(entityId, 'pokemonInfo');
    const sprite = entityManager.getComponent(entityId, 'sprite');
    const fighter = entityManager.getComponent(entityId, 'fighter');
    const partyMember = entityManager.getComponent(entityId, 'partyMember');
    const isEnemy = entityManager.hasComponent(entityId, 'aiControlled');

    // Indicador de aliado/enemigo (borde coloreado detrás del sprite)
    if (partyMember) {
      this._dibujarIndicadorEquipo(ctx, sx, sy, tileSize, INDICADOR_ALIADO);
    } else if (isEnemy) {
      this._dibujarIndicadorEquipo(ctx, sx, sy, tileSize, INDICADOR_ENEMIGO);
    }

    // Dibujar sprite o placeholder
    // El sprite se dibuja ligeramente más pequeño y centrado para dar margen visual
    const margen = Math.floor(tileSize * 0.1);
    const spriteSize = tileSize - margen * 2;
    const isFlashing = this.damageFlashes.has(entityId);

    const spriteUrl = sprite ? sprite.url : '';
    const imgElement = spriteUrl ? this.spriteManager.getSprite(spriteUrl) : null;

    if (isFlashing && imgElement) {
      // Dibujar con destello rojo usando offscreen canvas
      this._initOffscreenCanvas();
      this.offscreenCanvas.width = spriteSize;
      this.offscreenCanvas.height = spriteSize;
      this.offscreenCtx.clearRect(0, 0, spriteSize, spriteSize);
      
      // Dibujar la imagen
      this.offscreenCtx.drawImage(imgElement, 0, 0, spriteSize, spriteSize);
      
      // Colorear de rojo usando source-atop
      this.offscreenCtx.globalCompositeOperation = 'source-atop';
      this.offscreenCtx.fillStyle = 'rgba(255, 64, 64, 0.7)'; // Destello rojo translúcido
      this.offscreenCtx.fillRect(0, 0, spriteSize, spriteSize);
      this.offscreenCtx.globalCompositeOperation = 'source-over';
      
      // Dibujar offscreen canvas en el canvas principal
      ctx.drawImage(this.offscreenCanvas, sx + margen, sy + margen);
    } else if (isFlashing && !imgElement) {
      // Parpadeo de visibilidad (flicker) si es placeholder
      if (Math.floor(this._tiempo / 60) % 2 !== 0) {
        this.spriteManager.drawSprite(
          ctx,
          spriteUrl,
          sx + margen,
          sy + margen,
          spriteSize,
          spriteSize,
          pokemonInfo ? pokemonInfo.name : '?'
        );
      }
    } else {
      // Dibujo normal
      this.spriteManager.drawSprite(
        ctx,
        spriteUrl,
        sx + margen,
        sy + margen,
        spriteSize,
        spriteSize,
        pokemonInfo ? pokemonInfo.name : '?'
      );
    }

    // Dibujar barra de HP si el Pokémon tiene datos de vida
    if (fighter && fighter.hp !== undefined && fighter.maxHp !== undefined) {
      this._dibujarBarraHP(ctx, sx, sy, tileSize, fighter.hp, fighter.maxHp);
    }

    // Dibujar alerta y efectos de estado
    this._dibujarEfectosDeEstado(ctx, entityId, entityManager, sx, sy, tileSize, fighter);
  }

  /**
   * Dibuja el indicador de equipo (borde coloreado) alrededor del tile del Pokémon.
   * 
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas
   * @param {number} sx - Posición X en pantalla
   * @param {number} sy - Posición Y en pantalla
   * @param {number} size - Tamaño del tile
   * @param {string} color - Color del indicador (rgba)
   * @private
   */
  _dibujarIndicadorEquipo(ctx, sx, sy, size, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, size - 2, size - 2);
  }

  /**
   * Dibuja la barra de HP encima del Pokémon.
   * El color cambia según el porcentaje de vida:
   * - Verde (>50%), Amarillo (25-50%), Rojo (<25%)
   * 
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas
   * @param {number} sx - Posición X del tile en pantalla
   * @param {number} sy - Posición Y del tile en pantalla
   * @param {number} tileSize - Tamaño del tile
   * @param {number} hp - Puntos de vida actuales
   * @param {number} maxHp - Puntos de vida máximos
   * @private
   */
  _dibujarBarraHP(ctx, sx, sy, tileSize, hp, maxHp) {
    const porcentaje = Math.max(0, Math.min(1, hp / maxHp));

    // Dimensiones de la barra
    const anchoTotal = Math.floor(tileSize * HP_BAR.anchoPorcentaje);
    const alto = HP_BAR.altoPx;
    const barX = sx + (tileSize - anchoTotal) / 2;
    const barY = sy + HP_BAR.offsetY;

    // Fondo de la barra (oscuro semitransparente)
    ctx.fillStyle = HP_COLORES.fondo;
    ctx.fillRect(barX, barY, anchoTotal, alto);

    // Color de la vida según porcentaje
    let color;
    if (porcentaje > 0.5) {
      color = HP_COLORES.alto;
    } else if (porcentaje > 0.25) {
      color = HP_COLORES.medio;
    } else {
      color = HP_COLORES.bajo;
    }

    // Barra de vida
    const anchoVida = Math.floor(anchoTotal * porcentaje);
    ctx.fillStyle = color;
    ctx.fillRect(barX, barY, anchoVida, alto);

    // Borde fino de la barra
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(barX, barY, anchoTotal, alto);
  }

  /**
   * Dibuja un item en el mapa como un orbe coloreado con animación de rebote.
   * 
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas
   * @param {number} entityId - ID de la entidad
   * @param {Object} entityManager - Gestor de entidades ECS
   * @param {import('./Camera.js').Camera} camera - Cámara actual
   * @param {Object} pos - Componente de posición {x, y}
   * @private
   */
  _dibujarItem(ctx, entityId, entityManager, camera, pos) {
    const tileSize = camera.tileSize;
    const screenPos = camera.worldToScreen(pos.x, pos.y);

    const itemDrop = entityManager.getComponent(entityId, 'itemDrop');

    // Animación de rebote: cada item tiene fase diferente basada en su posición
    const fase = (pos.x * 7 + pos.y * 13) + this._tiempo * REBOTE_VELOCIDAD;
    const offsetY = Math.sin(fase) * REBOTE_AMPLITUD;

    // Centro del tile con offset de rebote
    const centroX = screenPos.x + tileSize / 2;
    const centroY = screenPos.y + tileSize / 2 + offsetY;

    // Radio del orbe (25% del tamaño del tile)
    const radio = tileSize * 0.25;

    // Color según tipo de item
    const tipoItem = (itemDrop && itemDrop.itemId) ? itemDrop.itemId.toLowerCase() : 'default';
    const color = ITEM_COLORES[tipoItem] || ITEM_COLORES.default;

    // Dibujar el orbe con brillo
    // Brillo exterior (glow)
    ctx.fillStyle = color + '40'; // 25% opacidad
    ctx.beginPath();
    ctx.arc(centroX, centroY, radio * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Orbe principal
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(centroX, centroY, radio, 0, Math.PI * 2);
    ctx.fill();

    // Reflejo de luz (punto blanco)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(centroX - radio * 0.3, centroY - radio * 0.3, radio * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Borde del orbe
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centroX, centroY, radio, 0, Math.PI * 2);
    ctx.stroke();
  }

  /**
   * Dibuja los indicadores de alerta (!) y los efectos de estado (PAR, PSN, etc.)
   * @private
   */
  _dibujarEfectosDeEstado(ctx, entityId, entityManager, sx, sy, tileSize, fighter) {
    let offsetY = -8; // Altura base sobre la cabeza

    // 1. Alerta pop-up '!' (si se acaba de alertar)
    if (this.alertAnimations.has(entityId)) {
      const anim = this.alertAnimations.get(entityId);
      const progress = anim.life / anim.maxLife;
      // Escalar tamaño para dar efecto pop
      const sizeScale = progress > 0.8 ? (1.0 - progress) * 5 : 1.0;
      
      ctx.save();
      ctx.fillStyle = '#ff3838'; // Rojo brillante
      ctx.font = `bold ${Math.floor(7 * sizeScale)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeText('!', sx + tileSize / 2, sy + offsetY);
      ctx.fillText('!', sx + tileSize / 2, sy + offsetY);
      ctx.restore();
      offsetY -= 8; // Desplazar hacia arriba para otros efectos si hay
    } else {
      // 2. Si no tiene animación de alerta activa, pero está persiguiendo (chase), dibujar un '!' flotante sutil
      const ai = entityManager.getComponent(entityId, 'aiControlled');
      if (ai && ai.behavior === 'chase') {
        const pulse = Math.sin(this._tiempo * 0.01) * 1.5;
        ctx.save();
        ctx.fillStyle = '#ff3838';
        ctx.font = 'bold 6px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.strokeText('!', sx + tileSize / 2, sy + offsetY + pulse);
        ctx.fillText('!', sx + tileSize / 2, sy + offsetY + pulse);
        ctx.restore();
        offsetY -= 7;
      }
    }

    // 3. Efectos de estado de Pokémon (Dormido, Envenenado, Quemado, etc.)
    if (fighter && fighter.statusEffects && fighter.statusEffects.length > 0) {
      ctx.save();
      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;

      for (const effect of fighter.statusEffects) {
        let text = '';
        let color = '#ffffff';
        let animate = false;

        switch (effect) {
          case 'sleep':
            text = 'zZz';
            color = '#a5f3fc'; // Celeste brillante
            animate = true;
            break;
          case 'poison':
            text = 'PSN';
            color = '#d946ef'; // Morado
            break;
          case 'burn':
            text = 'BRN';
            color = '#f97316'; // Naranja
            break;
          case 'paralyze':
            text = 'PAR';
            color = '#eab308'; // Amarillo
            break;
          case 'freeze':
            text = 'FRZ';
            color = '#38bdf8'; // Cyan claro
            break;
          case 'confuse':
            text = '???';
            color = '#fbbf24'; // Amarillo/Ambar
            break;
        }

        if (text) {
          const oscY = animate ? Math.sin(this._tiempo * 0.005) * 1.5 : 0;
          ctx.fillStyle = color;
          ctx.strokeText(text, sx + tileSize / 2, sy + offsetY + oscY);
          ctx.fillText(text, sx + tileSize / 2, sy + offsetY + oscY);
          offsetY -= 7; // Subir si hay múltiples estados
        }
      }
      ctx.restore();
    }
  }

  /**
   * Renderiza los textos de daño flotantes animados
   * @private
   */
  _renderFloatingTexts(ctx, camera) {
    ctx.save();
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const text of this.floatingTexts) {
      const screenPos = camera.worldToScreen(text.x, text.y);
      const alpha = Math.max(0, Math.min(1, text.life / text.maxLife));
      
      ctx.globalAlpha = alpha;
      ctx.fillStyle = text.color;
      ctx.font = `bold ${text.isCritical ? 7 : 6}px "Press Start 2P", monospace`;
      
      // Borde para legibilidad
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.strokeText(text.text, screenPos.x, screenPos.y);
      ctx.fillText(text.text, screenPos.x, screenPos.y);
    }
    
    ctx.restore();
  }
}
