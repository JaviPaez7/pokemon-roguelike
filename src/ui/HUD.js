/**
 * HUD.js — Heads-Up Display del juego
 * Muestra información del Pokémon activo, piso, minimap
 */

import { COLORS, TILE_SIZE } from '../constants.js';

export class HUD {
  constructor() {
    this.showMinimap = false;
    this.animationFrame = 0;
  }

  /**
   * Renderiza el HUD completo
   * @param {CanvasRenderingContext2D} ctx - Contexto del canvas
   * @param {Object} gameState - Estado del juego
   * @param {number} canvasWidth - Ancho del canvas
   * @param {number} canvasHeight - Alto del canvas
   */
  render(ctx, gameState, canvasWidth, canvasHeight) {
    this.animationFrame++;
    
    this.renderFloorInfo(ctx, gameState, canvasWidth);
    this.renderPartyStatus(ctx, gameState, canvasWidth, canvasHeight);
    this.renderControls(ctx, canvasWidth, canvasHeight);
    this.renderMessageLog(ctx, gameState, canvasWidth, canvasHeight);
    this.renderActiveMoves(ctx, gameState, canvasWidth, canvasHeight);
    
    if (this.showMinimap && gameState.tileMap) {
      this.renderMinimap(ctx, gameState, canvasWidth);
    }
  }

  /**
   * Info del piso actual (esquina superior izquierda)
   */
  renderFloorInfo(ctx, gameState, canvasWidth) {
    const padding = 8;
    const width = 200;
    const height = 30;

    ctx.save();

    // Fondo
    ctx.fillStyle = 'rgba(10, 10, 26, 0.9)';
    ctx.fillRect(padding, padding, width, height);
    ctx.strokeStyle = COLORS.UI_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(padding, padding, width, height);

    // Texto del piso
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.fillStyle = COLORS.UI_TEXT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    
    const zoneName = gameState.zoneName || 'Mazmorra';
    ctx.fillStyle = '#ffcc44';
    ctx.fillText(`${zoneName}`, padding + 8, padding + 10);
    ctx.fillStyle = COLORS.UI_TEXT;
    ctx.fillText(`Piso ${gameState.currentFloor || 1}`, padding + 8, padding + 22);

    ctx.restore();
  }

  /**
   * Estado del equipo (esquina superior derecha)
   */
  renderPartyStatus(ctx, gameState, canvasWidth, canvasHeight) {
    if (!gameState.party || gameState.party.length === 0) return;

    const padding = 8;
    const panelWidth = 180;
    const pokemonHeight = 28;
    const panelHeight = gameState.party.length * pokemonHeight + 12;
    const x = canvasWidth - panelWidth - padding;

    ctx.save();

    // Fondo
    ctx.fillStyle = 'rgba(10, 10, 26, 0.9)';
    ctx.fillRect(x, padding, panelWidth, panelHeight);
    ctx.strokeStyle = COLORS.UI_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, padding, panelWidth, panelHeight);

    // Cada Pokémon del equipo
    for (let i = 0; i < gameState.party.length; i++) {
      const poke = gameState.party[i];
      const py = padding + 6 + i * pokemonHeight;
      
      // Indicador de líder
      if (poke.isLeader) {
        ctx.fillStyle = 'rgba(96, 165, 250, 0.15)';
        ctx.fillRect(x + 2, py - 2, panelWidth - 4, pokemonHeight - 2);
      }

      // Nombre y nivel
      ctx.font = '7px "Press Start 2P", monospace';
      ctx.fillStyle = poke.hp > 0 ? COLORS.UI_TEXT : '#666';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${poke.name}`, x + 8, py);
      ctx.fillStyle = '#aaa';
      ctx.fillText(`Nv.${poke.level}`, x + panelWidth - 50, py);

      // Barra de HP
      const barX = x + 8;
      const barY = py + 12;
      const barWidth = panelWidth - 20;
      const barHeight = 4;
      const hpPercent = poke.maxHp > 0 ? poke.hp / poke.maxHp : 0;

      // Fondo de la barra
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(barX, barY, barWidth, barHeight);

      // Relleno de HP
      if (hpPercent > 0.5) {
        ctx.fillStyle = COLORS.HP_GREEN;
      } else if (hpPercent > 0.25) {
        ctx.fillStyle = COLORS.HP_YELLOW;
      } else {
        ctx.fillStyle = COLORS.HP_RED;
      }
      ctx.fillRect(barX, barY, barWidth * hpPercent, barHeight);

      // Borde de la barra
      ctx.strokeStyle = 'rgba(74, 74, 106, 0.5)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(barX, barY, barWidth, barHeight);

      // Texto HP
      ctx.font = '7px "Press Start 2P", monospace';
      ctx.fillStyle = '#888';
      ctx.fillText(`${poke.hp}/${poke.maxHp}`, barX + barWidth + 2 - 44, barY - 1);
    }

    ctx.restore();
  }

  /**
   * Recordatorio de controles (esquina inferior derecha)
   */
  renderControls(ctx, canvasWidth, canvasHeight) {
    const controls = [
      'WASD:Mover  Z:Atacar',
      'X:Items  C:Equipo',
      'M:Mapa   Esc:Pausa'
    ];

    const padding = 8;
    const lineHeight = 11;
    const bgHeight = controls.length * lineHeight + 8;
    const bgWidth = 170;
    const x = canvasWidth - bgWidth - padding;
    const y = canvasHeight - bgHeight - padding;

    ctx.save();

    ctx.fillStyle = 'rgba(10, 10, 26, 0.7)';
    ctx.fillRect(x, y, bgWidth, bgHeight);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.fillStyle = 'rgba(160, 160, 200, 0.6)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let i = 0; i < controls.length; i++) {
      ctx.fillText(controls[i], x + 6, y + 4 + i * lineHeight);
    }

    ctx.restore();
  }

  /**
   * Minimap (esquina superior derecha, debajo del party status)
   */
  renderMinimap(ctx, gameState, canvasWidth) {
    const tileMap = gameState.tileMap;
    if (!tileMap) return;

    const scale = 2;
    const mapW = tileMap.width * scale;
    const mapH = tileMap.height * scale;
    const padding = 8;
    const x = canvasWidth - mapW - padding;
    const y = canvasWidth > 600 ? 180 : 100; // Debajo del party

    ctx.save();

    // Fondo
    ctx.fillStyle = 'rgba(10, 10, 26, 0.95)';
    ctx.fillRect(x - 2, y - 2, mapW + 4, mapH + 4);
    ctx.strokeStyle = COLORS.UI_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, mapW + 4, mapH + 4);

    // Dibujar tiles
    for (let ty = 0; ty < tileMap.height; ty++) {
      for (let tx = 0; tx < tileMap.width; tx++) {
        const vis = tileMap.getVisibility(tx, ty);
        if (vis === 0) continue;

        const tile = tileMap.getTile(tx, ty);
        if (!tile) continue;

        if (vis === 2) {
          ctx.fillStyle = tile.walkable ? '#6a6a8a' : '#3a3a5a';
        } else {
          ctx.fillStyle = tile.walkable ? '#3a3a4a' : '#2a2a3a';
        }
        ctx.fillRect(x + tx * scale, y + ty * scale, scale, scale);
      }
    }

    // Posición del jugador (punto parpadeante)
    if (gameState.playerPos) {
      const blink = Math.sin(this.animationFrame * 0.1) > 0;
      ctx.fillStyle = blink ? '#ffcc44' : '#ff8800';
      ctx.fillRect(
        x + gameState.playerPos.x * scale - 1,
        y + gameState.playerPos.y * scale - 1,
        scale + 2,
        scale + 2
      );
    }

    // Posición de escaleras
    if (gameState.stairsPos) {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(
        x + gameState.stairsPos.x * scale,
        y + gameState.stairsPos.y * scale,
        scale,
        scale
      );
    }

    ctx.restore();
  }

  /**
   * Toggle minimap
   */
  toggleMinimap() {
    this.showMinimap = !this.showMinimap;
  }

  /**
   * Historial de mensajes de combate (parte inferior izquierda)
   */
  renderMessageLog(ctx, gameState, canvasWidth, canvasHeight) {
    const messages = gameState.getMessageLog ? gameState.getMessageLog() : (gameState._messageLog || []);
    if (messages.length === 0) return;

    // Tomar los últimos 4 mensajes
    const recent = messages.slice(-4);
    const padding = 8;
    const lineHeight = 11;
    const bgHeight = recent.length * lineHeight + 8;
    const bgWidth = 310; // Ocupa el ancho a la izquierda de los controles
    const x = padding;
    const y = canvasHeight - bgHeight - padding;

    ctx.save();

    // Fondo semitransparente oscuro
    ctx.fillStyle = 'rgba(10, 10, 26, 0.85)';
    ctx.fillRect(x, y, bgWidth, bgHeight);
    ctx.strokeStyle = COLORS.UI_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, bgWidth, bgHeight);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let i = 0; i < recent.length; i++) {
      const msg = recent[i];
      const msgY = y + 4 + i * lineHeight;
      
      // Determinar color de texto según contenido
      let color = COLORS.UI_TEXT;
      if (msg.includes('¡Es super eficaz!')) {
        color = COLORS.SUPER_EFFECTIVE;
      } else if (msg.includes('No es muy eficaz...')) {
        color = COLORS.NOT_EFFECTIVE;
      } else if (msg.includes('crítico')) {
        color = COLORS.CRITICAL;
      } else if (msg.includes('se debilitó')) {
        color = COLORS.HP_RED;
      } else if (msg.includes('Ataque listo')) {
        color = '#60a5fa'; // Azul claro
      } else if (msg.includes('subió de nivel') || msg.includes('aprendió')) {
        color = COLORS.HP_GREEN;
      }
      
      ctx.fillStyle = color;
      ctx.fillText(msg, x + 6, msgY);
    }

    ctx.restore();
  }

  /**
   * Lista de movimientos del Pokémon activo (encima del log de mensajes)
   */
  renderActiveMoves(ctx, gameState, canvasWidth, canvasHeight) {
    if (!gameState.party || gameState.party.length === 0) return;
    
    // Obtener el líder (Pokémon activo)
    const leader = gameState.party.find(p => p.isLeader) || gameState.party[0];
    if (!leader) return;

    // Obtener el componente de información del pokemon
    const leaderEntityId = gameState._playerId;
    if (!leaderEntityId) return;

    const info = gameState.entityManager.getComponent(leaderEntityId, 'pokemonInfo');
    if (!info || !info.currentMoves || info.currentMoves.length === 0) return;

    const padding = 8;
    const moveHeight = 11;
    const panelWidth = 140;
    const panelHeight = info.currentMoves.length * moveHeight + 14;
    
    // Posicionar encima del log de mensajes
    const messages = gameState.getMessageLog ? gameState.getMessageLog() : (gameState._messageLog || []);
    const logHeight = messages.length > 0 ? (Math.min(messages.length, 4) * 11 + 8) : 0;
    
    const x = padding;
    const y = canvasHeight - (logHeight > 0 ? logHeight + padding : 0) - panelHeight - padding;

    ctx.save();

    // Fondo
    ctx.fillStyle = 'rgba(10, 10, 26, 0.85)';
    ctx.fillRect(x, y, panelWidth, panelHeight);
    ctx.strokeStyle = COLORS.UI_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, panelWidth, panelHeight);

    // Título
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.fillStyle = '#ffcc44';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ATAQUES (1-4)', x + 6, y + 6);

    // Listar movimientos
    ctx.font = '7px "Press Start 2P", monospace';
    
    info.currentMoves.forEach((slot, idx) => {
      const moveData = gameState.movesData.find(m => m.id === slot.moveId);
      if (!moveData) return;

      const isSelected = idx === (gameState._selectedMoveIndex || 0);
      const myY = y + 14 + idx * moveHeight;

      // Dibujar cursor de selección
      if (isSelected) {
        ctx.fillStyle = COLORS.SUPER_EFFECTIVE;
        ctx.fillText('▶', x + 6, myY);
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = 'rgba(224, 224, 224, 0.5)';
      }

      const moveName = moveData.name.substring(0, 10);
      ctx.fillText(`${moveName}`, x + 14, myY);
      
      // Dibujar PP
      ctx.fillStyle = slot.currentPP === 0 ? COLORS.HP_RED : (isSelected ? '#ffcc44' : 'rgba(224, 224, 224, 0.5)');
      ctx.fillText(`${slot.currentPP}/${slot.maxPP}`, x + panelWidth - 32, myY);
    });

    ctx.restore();
  }
}
