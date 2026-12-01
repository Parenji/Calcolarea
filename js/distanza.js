/* ==========================================================================
   Campagna AI — misura di distanze (segmento A-B o spezzata A-B-C...)
   --------------------------------------------------------------------------
   Strumento a parte rispetto agli appezzamenti: la linea sta in un suo livello
   e non si salva. Mentre si traccia si leggono la lunghezza di ogni tratto
   e il totale; a misura chiusa la linea resta sulla mappa finché non se ne
   inizia un'altra o non si preme «Elimina».

   Le lunghezze sono geodetiche (WGS84, `ol.sphere`), come per i perimetri.
   ========================================================================== */

Campagna.distanza = (function () {
  'use strict';

  var map = null;
  var source = null;
  var layer = null;
  var interaction = null;
  var inCorso = null;
  var hooks = {};

  var COLORE = '#d6336c';

  var FONT = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  var stileLinea = new ol.style.Style({
    stroke: new ol.style.Stroke({ color: 'rgba(255,255,255,0.9)', width: 6 })
  });
  var stileTraccia = new ol.style.Style({
    stroke: new ol.style.Stroke({ color: COLORE, width: 3 })
  });
  var stileVertice = new ol.style.Style({
    image: new ol.style.Circle({
      radius: 5,
      fill: new ol.style.Fill({ color: '#ffffff' }),
      stroke: new ol.style.Stroke({ color: COLORE, width: 2.5 })
    })
  });

  function lunghezza(coordinate) {
    return ol.sphere.getLength(new ol.geom.LineString(coordinate));
  }

  /** Lunghezza totale di una linea, in metri. */
  function totaleM(geometria) {
    var c = geometria.getCoordinates();
    return c.length < 2 ? 0 : ol.sphere.getLength(geometria);
  }

  function etichetta(punto, testo, totale) {
    return new ol.style.Style({
      geometry: new ol.geom.Point(punto),
      zIndex: totale ? 20 : 10,
      text: new ol.style.Text({
        text: testo,
        font: totale ? FONT.replace('600 13px', '700 14px') : FONT,
        fill: new ol.style.Fill({ color: totale ? '#ffffff' : '#12261a' }),
        stroke: totale ? undefined : new ol.style.Stroke({ color: 'rgba(255,255,255,0.95)', width: 4 }),
        backgroundFill: totale ? new ol.style.Fill({ color: COLORE }) : undefined,
        padding: totale ? [3, 6, 3, 6] : undefined,
        offsetY: totale ? -16 : 0,
        overflow: true,
        textAlign: 'center',
        textBaseline: 'middle'
      })
    });
  }

  function stile(feature) {
    var geometria = feature.getGeometry();
    if (!geometria) return null;

    if (geometria.getType() === 'Point') return stileVertice;
    if (geometria.getType() !== 'LineString') return null;

    var coordinate = geometria.getCoordinates();
    var risultato = [stileLinea, stileTraccia];

    // un punto in più per ogni vertice già posato
    coordinate.forEach(function (c) {
      risultato.push(new ol.style.Style({ geometry: new ol.geom.Point(c), image: stileVertice.getImage(), zIndex: 5 }));
    });

    if (coordinate.length < 2) return risultato;

    // lunghezza di ogni tratto, a metà del tratto (solo se ce n'è più di uno)
    if (coordinate.length > 2) {
      for (var i = 1; i < coordinate.length; i += 1) {
        var a = coordinate[i - 1];
        var b = coordinate[i];
        var metri = lunghezza([a, b]);
        if (metri < 0.05) continue;
        risultato.push(
          etichetta([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Campagna.measure.formatLength(metri), false)
        );
      }
    }

    // totale, sull'ultimo punto
    risultato.push(
      etichetta(
        coordinate[coordinate.length - 1],
        (coordinate.length > 2 ? 'Totale ' : '') + Campagna.measure.formatLength(totaleM(geometria)),
        true
      )
    );
    return risultato;
  }

  function init(olMap, callbacks) {
    map = olMap;
    hooks = callbacks || {};
    source = new ol.source.Vector();
    layer = new ol.layer.Vector({
      source: source,
      style: stile,
      zIndex: 150,
      updateWhileAnimating: true,
      updateWhileInteracting: true
    });
    map.addLayer(layer);
  }

  function ferma() {
    if (interaction) {
      map.removeInteraction(interaction);
      interaction = null;
    }
    inCorso = null;
  }

  /** Cancella la linea sulla mappa. Vero se c'era qualcosa da cancellare. */
  function cancella() {
    var presente = !!source && source.getFeatures().length > 0;
    if (source) source.clear();
    return presente;
  }

  /** Comincia una nuova misura (la precedente sparisce). */
  function avvia(onFine) {
    ferma();
    source.clear();

    interaction = new ol.interaction.Draw({
      source: source,
      type: 'LineString',
      style: stile,
      snapTolerance: 12
    });

    interaction.on('drawstart', function (event) {
      inCorso = event.feature;
    });

    interaction.on('drawend', function (event) {
      var geometria = event.feature.getGeometry();
      var testo = Campagna.measure.formatLength(totaleM(geometria));
      ferma();
      if (onFine) onFine(testo);
    });

    map.addInteraction(interaction);
  }

  /**
   * Chiude la misura in corso con i punti già messi (tasto Invio).
   * Vero se la misura è stata chiusa.
   */
  function chiudi() {
    if (!interaction || !inCorso) return false;
    interaction.finishDrawing();
    return true;
  }

  /** Annulla l'ultimo punto posato (tasto Backspace). */
  function annullaUltimo() {
    if (interaction && inCorso) interaction.removeLastPoint();
  }

  return {
    init: init,
    avvia: avvia,
    ferma: ferma,
    cancella: cancella,
    chiudi: chiudi,
    annullaUltimo: annullaUltimo,
    inCorso: function () {
      return !!interaction;
    },
    presente: function () {
      return !!source && source.getFeatures().length > 0;
    }
  };
})();
