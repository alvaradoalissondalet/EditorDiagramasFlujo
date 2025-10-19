const canvas = document.getElementById("diagram-canvas");
const nodesLayer = document.getElementById("nodes-layer");
const connectionsLayer = document.getElementById("connections-layer");
const tempConnectionLayer = document.getElementById("temp-connection-layer");
const db = new PouchDB("diagramas");

let draggedType = null;
let isDraggingNode = false;
let draggedNode = null;
let dragOffset = { x: 0, y: 0 };
let nodeIdCounter = 0;
let connections = [];
let isDrawingConnection = false;
let connectionStartNode = null;
let tempLine = null;
let currentDiagramId = "current-diagram";

// Drag/drop
document.querySelectorAll(".element").forEach(el => {
  el.addEventListener("dragstart", e => {
    draggedType = e.target.dataset.type;
  });
});

canvas.addEventListener("dragover", e => e.preventDefault());

canvas.addEventListener("drop", e => {
  if (!draggedType) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  createNode(draggedType, x, y);
  draggedType = null;
});

function createNode(type, x, y, text = "Editar texto") {
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.classList.add("node-group");
  group.setAttribute("transform", `translate(${x},${y})`);
  group.setAttribute("data-type", type);
  group.setAttribute("data-id", `node-${nodeIdCounter++}`);

  createNodeShape(group, type, text);
  nodesLayer.appendChild(group);
}

function createNodeShape(group, type, text) {
  let shape = null;
  const foreign = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
  const div = document.createElement("div");

  // Texto
  div.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  div.setAttribute("contenteditable", "true");
  div.setAttribute("class", "svg-textbox");
  div.innerText = text;

  function updateSize() {
    const isEmpty = div.innerText.trim() === "";
    const maxWidth = 300;
    const width = isEmpty ? 100 : Math.min(maxWidth, div.scrollWidth + 16);
    const height = isEmpty ? 40 : Math.max(40, div.scrollHeight + 16);

    foreign.setAttribute("x", -width / 2);
    foreign.setAttribute("y", -height / 2);
    foreign.setAttribute("width", width);
    foreign.setAttribute("height", height);

    if (type === "proceso" || type === "comentario") {
      shape.setAttribute("x", -width / 2);
      shape.setAttribute("y", -height / 2);
      shape.setAttribute("width", width);
      shape.setAttribute("height", height);
    }

    if (type === "inicio") {
      shape.setAttribute("rx", width / 2);
      shape.setAttribute("ry", height / 2);
      shape.setAttribute("cx", 0);
      shape.setAttribute("cy", 0);
    }

    if (type === "io") {
      shape.setAttribute("points", `${-width / 2},${-height / 2} ${width / 2},${-height / 2} ${(width / 2) - 20},${height / 2} ${-(width / 2) + 20},${height / 2}`);
    }

    if (type === "decision") {
      const w = Math.min(200, width) / 2;
      const h = height / 2;
      shape.setAttribute("points", `0,${-h} ${w},0 0,${h} ${-w},0`);
    }
    
    redrawConnections();
  }

  div.addEventListener("input", updateSize);

  switch (type) {
    case "inicio":
      shape = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
      shape.setAttribute("rx", 60);
      shape.setAttribute("ry", 30);
      shape.setAttribute("cx", 0);
      shape.setAttribute("cy", 0);
      break;
    case "proceso":
      shape = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      shape.setAttribute("x", -60);
      shape.setAttribute("y", -30);
      shape.setAttribute("width", 120);
      shape.setAttribute("height", 60);
      break;
    case "comentario":
      shape = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      shape.setAttribute("x", -60);
      shape.setAttribute("y", -30);
      shape.setAttribute("width", 120);
      shape.setAttribute("height", 60);
      break;
    case "decision":
      shape = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      shape.setAttribute("points", "0,-40 60,0 0,40 -60,0");
      break;
    case "io":
      shape = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      shape.setAttribute("points", "-60,-30 60,-30 40,30 -80,30");
      break;
  }

  shape.classList.add("node-shape");
  if (type === "comentario") {
    shape.classList.add("node-comentario");
  }

  foreign.appendChild(div);
  group.appendChild(shape);
  
  // Handles para si/no
  if (type === "decision") {
    const handleSi = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    handleSi.classList.add("connection-handle");
    handleSi.setAttribute("cx", 60);
    handleSi.setAttribute("cy", 0);
    handleSi.setAttribute("r", 6);
    handleSi.setAttribute("data-label", "si");
    
    const handleNo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    handleNo.classList.add("connection-handle");
    handleNo.setAttribute("cx", -60);
    handleNo.setAttribute("cy", 0);
    handleNo.setAttribute("r", 6);
    handleNo.setAttribute("data-label", "no");
    
    const labelSi = document.createElementNS("http://www.w3.org/2000/svg", "text");
    labelSi.setAttribute("x", 75);
    labelSi.setAttribute("y", 5);
    labelSi.setAttribute("fill", "#042646");
    labelSi.setAttribute("font-size", "12");
    labelSi.setAttribute("font-weight", "600");
    labelSi.textContent = "Sí";
    labelSi.style.pointerEvents = "none";
    
    const labelNo = document.createElementNS("http://www.w3.org/2000/svg", "text");
    labelNo.setAttribute("x", -85);
    labelNo.setAttribute("y", 5);
    labelNo.setAttribute("fill", "#042646");
    labelNo.setAttribute("font-size", "12");
    labelNo.setAttribute("font-weight", "600");
    labelNo.textContent = "No";
    labelNo.style.pointerEvents = "none";
    
    group.appendChild(handleSi);
    group.appendChild(handleNo);
    group.appendChild(labelSi);
    group.appendChild(labelNo);
    group.appendChild(foreign);
    
    handleSi.addEventListener("mousedown", startConnection);
    handleNo.addEventListener("mousedown", startConnection);
  } else if (type === "comentario") {
    const handle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    handle.classList.add("connection-handle");
    handle.setAttribute("cx", -60);
    handle.setAttribute("cy", 0);
    handle.setAttribute("r", 6);
    
    group.appendChild(handle);
    group.appendChild(foreign);
    
    handle.addEventListener("mousedown", startConnection);
  } else {
    const handle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    handle.classList.add("connection-handle");
    handle.setAttribute("cx", 0);
    handle.setAttribute("cy", 40);
    handle.setAttribute("r", 6);
    
    group.appendChild(handle);
    group.appendChild(foreign);
    
    handle.addEventListener("mousedown", startConnection);
  }
  
  group.addEventListener("mousedown", startDragNode);
  group.addEventListener("contextmenu", deleteNode);
  
  setTimeout(updateSize, 0);
}

// Mover nodos
function startDragNode(e) {
  if (e.target.classList.contains("svg-textbox") || e.target.isContentEditable) return;
  if (e.target.classList.contains("connection-handle")) return;
  
  e.preventDefault();
  isDraggingNode = true;
  draggedNode = e.currentTarget;
  
  // Calcular offset
  const transform = draggedNode.getAttribute("transform");
  const match = transform.match(/translate\(([-\d.]+),([-\d.]+)\)/);
  const nodeX = parseFloat(match[1]);
  const nodeY = parseFloat(match[2]);
  
  const rect = canvas.getBoundingClientRect();
  dragOffset.x = (e.clientX - rect.left) - nodeX;
  dragOffset.y = (e.clientY - rect.top) - nodeY;
  
  document.addEventListener("mousemove", dragNode);
  document.addEventListener("mouseup", stopDragNode);
}

function dragNode(e) {
  if (!isDraggingNode || !draggedNode) return;
  
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left - dragOffset.x;
  const y = e.clientY - rect.top - dragOffset.y;
  
  draggedNode.setAttribute("transform", `translate(${x},${y})`);
  redrawConnections();
}

function stopDragNode() {
  isDraggingNode = false;
  draggedNode = null;
  document.removeEventListener("mousemove", dragNode);
  document.removeEventListener("mouseup", stopDragNode);
}

// Conexiones simplificadas
function startConnection(e) {
  e.stopPropagation();
  e.preventDefault();
  
  isDrawingConnection = true;
  connectionStartNode = e.target.parentElement;
  const label = e.target.getAttribute("data-label") || "";
  
  const nodeId = connectionStartNode.getAttribute("data-id");
  const nodeType = connectionStartNode.getAttribute("data-type");
  const startPos = getNodePosition(nodeId);
  
  // Posición inicial según el tipo de nodo y handle
  let startX = startPos.x;
  let startY = startPos.y + 40;
  
  if (label === "si") {
    startX = startPos.x + 60;
    startY = startPos.y;
  } else if (label === "no") {
    startX = startPos.x - 60;
    startY = startPos.y;
  } else if (nodeType === "comentario") {
    startX = startPos.x - 60;
    startY = startPos.y;
  }
  
  tempLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
  tempLine.classList.add("temp-connection");
  tempLine.setAttribute("x1", startX);
  tempLine.setAttribute("y1", startY);
  tempLine.setAttribute("x2", startX);
  tempLine.setAttribute("y2", startY);
  tempLine.setAttribute("data-label", label);
  tempLine.setAttribute("data-source-type", nodeType);
  tempConnectionLayer.appendChild(tempLine);
  
  document.addEventListener("mousemove", drawTempConnection);
  document.addEventListener("mouseup", endConnection);
}

function drawTempConnection(e) {
  if (!isDrawingConnection || !tempLine) return;
  
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  tempLine.setAttribute("x2", x);
  tempLine.setAttribute("y2", y);
}

function endConnection(e) {
  if (!isDrawingConnection) return;
  
  document.removeEventListener("mousemove", drawTempConnection);
  document.removeEventListener("mouseup", endConnection);
  
  // Verificar si terminó cerca de un nodo
  const targetNode = findNodeAtPosition(e);
  
  if (targetNode && targetNode !== connectionStartNode) {
    const fromId = connectionStartNode.getAttribute("data-id");
    const toId = targetNode.getAttribute("data-id");
    const label = tempLine.getAttribute("data-label") || "";
    const sourceType = tempLine.getAttribute("data-source-type") || "";
    const targetType = targetNode.getAttribute("data-type");
    
    connections.push({ 
      from: fromId, 
      to: toId, 
      label: label,
      sourceType: sourceType,
      targetType: targetType
    });
    redrawConnections();
  }
  
  if (tempLine) {
    tempLine.remove();
    tempLine = null;
  }
  
  isDrawingConnection = false;
  connectionStartNode = null;
}

function findNodeAtPosition(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  const nodes = nodesLayer.querySelectorAll(".node-group");
  for (let node of nodes) {
    const pos = getNodePosition(node.getAttribute("data-id"));
    if (!pos) continue;
    
    const distance = Math.sqrt(Math.pow(x - pos.x, 2) + Math.pow(y - pos.y, 2));
    if (distance < 70) {
      return node;
    }
  }
  return null;
}

function deleteNode(e) {
  e.preventDefault();
  const node = e.currentTarget;
  const nodeId = node.getAttribute("data-id");
  
  connections = connections.filter(conn => conn.from !== nodeId && conn.to !== nodeId);
  
  node.remove();
  redrawConnections();
}

function getNodePosition(nodeId) {
  const node = nodesLayer.querySelector(`[data-id="${nodeId}"]`);
  if (!node) return null;
  
  const transform = node.getAttribute("transform");
  const match = transform.match(/translate\(([-\d.]+),([-\d.]+)\)/);
  const type = node.getAttribute("data-type");
  return { 
    x: parseFloat(match[1]), 
    y: parseFloat(match[2]),
    type: type 
  };
}

function redrawConnections() {
  connectionsLayer.innerHTML = "";
  
  const targetGroups = {};
  connections.forEach(conn => {
    if (!targetGroups[conn.to]) {
      targetGroups[conn.to] = [];
    }
    targetGroups[conn.to].push({ 
      from: conn.from, 
      label: conn.label || "",
      sourceType: conn.sourceType || "",
      targetType: conn.targetType || ""
    });
  });
  
  Object.keys(targetGroups).forEach(toId => {
    const sources = targetGroups[toId];
    const target = getNodePosition(toId);
    const targetNode = nodesLayer.querySelector(`[data-id="${toId}"]`);
    const targetType = targetNode ? targetNode.getAttribute("data-type") : "";
    
    if (!target) return;
    
    if (sources.length === 1) {
      const sourceNode = nodesLayer.querySelector(`[data-id="${sources[0].from}"]`);
      const sourceType = sourceNode ? sourceNode.getAttribute("data-type") : "";
      const source = getNodePosition(sources[0].from);
      if (!source) return;
      
      let startX = source.x;
      let startY = source.y + 40;
      let endX = target.x;
      let endY = target.y - 40;
      
      if (sources[0].label === "si") {
        startX = source.x + 60;
        startY = source.y;
      } else if (sources[0].label === "no") {
        startX = source.x - 60;
        startY = source.y;
      } else if (sourceType === "comentario") {
        startX = source.x - 60;
        startY = source.y;
      }
      
      if (targetType === "comentario") {
        endX = target.x - 60;
        endY = target.y;
      }
      
      const isDashed = sourceType === "comentario" || targetType === "comentario";
      drawArrow(startX, startY, endX, endY, sources[0].from, toId, sources[0].label, false, isDashed);
    } else {
      const sourcePositions = sources.map(s => {
        const node = nodesLayer.querySelector(`[data-id="${s.from}"]`);
        const pos = getNodePosition(s.from);
        const type = node ? node.getAttribute("data-type") : "";
        return pos ? { ...pos, from: s.from, label: s.label, type: type } : null;
      }).filter(p => p);
      
      if (sourcePositions.length === 0) return;
      
      const avgX = sourcePositions.reduce((sum, p) => sum + p.x, 0) / sourcePositions.length;
      const mergeY = target.y - 80;
      
      let endX = target.x;
      let endY = target.y - 40;
      if (targetType === "comentario") {
        endX = target.x - 60;
        endY = target.y;
      }
      
      sourcePositions.forEach((source) => {
        let startX = source.x;
        let startY = source.y + 40;
        
        if (source.label === "si") {
          startX = source.x + 60;
          startY = source.y;
        } else if (source.label === "no") {
          startX = source.x - 60;
          startY = source.y;
        } else if (source.type === "comentario") {
          startX = source.x - 60;
          startY = source.y;
        }
        
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const d = `M ${startX} ${startY} L ${startX} ${mergeY} L ${avgX} ${mergeY}`;
        path.setAttribute("d", d);
        path.classList.add("connection-line");
        
        const isDashed = source.type === "comentario" || targetType === "comentario";
        if (isDashed) {
          path.classList.add("connection-line-dashed");
        }
        
        path.addEventListener("contextmenu", (e) => deleteConnection(e, source.from, toId));
        connectionsLayer.appendChild(path);
      });
      
      const hasCommentSource = sourcePositions.some(s => s.type === "comentario");
      const isDashed = hasCommentSource || targetType === "comentario";
      drawArrow(avgX, mergeY, endX, endY, null, toId, "", true, isDashed);
    }
  });
}

function drawArrow(x1, y1, x2, y2, fromId, toId, label = "", isMerged = false, isDashed = false) {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", x1);
  line.setAttribute("y1", y1);
  line.setAttribute("x2", x2);
  line.setAttribute("y2", y2);
  line.setAttribute("marker-end", "url(#arrowhead)");
  
  line.classList.add("connection-line");
  if (isDashed) {
    line.classList.add("connection-line-dashed");
  }
  
  if (!isMerged && fromId) {
    line.addEventListener("contextmenu", (e) => deleteConnection(e, fromId, toId));
  }
  
  connectionsLayer.appendChild(line);
}

function deleteConnection(e, fromId, toId) {
  e.preventDefault();
  e.stopPropagation();
  connections = connections.filter(conn => !(conn.from === fromId && conn.to === toId));
  redrawConnections();
}

// Exportar diagrama
document.getElementById("export-json").addEventListener("click", () => {
  const nodes = [...nodesLayer.querySelectorAll("g")].map((g) => {
    const transform = g.getAttribute("transform");
    const match = transform.match(/translate\(([-\d.]+),([-\d.]+)\)/);
    const type = g.getAttribute("data-type");
    const id = g.getAttribute("data-id");
    const div = g.querySelector("div");
    const text = div ? div.innerText : "";
    return { 
      id,
      type, 
      text,
      x: parseFloat(match[1]),
      y: parseFloat(match[2])
    };
  });
  
  const name = document.getElementById("diagram-name").value.trim() || "diagrama";
  const diagramData = {
    name: name,
    nodes: nodes,
    connections: connections,
    createdAt: new Date().toISOString()
  };
  
  const blob = new Blob([JSON.stringify(diagramData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

// Guardar en PouchDB
document.getElementById("save-diagram").addEventListener("click", () => {
  const nodes = [...nodesLayer.querySelectorAll("g")].map((g) => {
    const transform = g.getAttribute("transform");
    const match = transform.match(/translate\(([-\d.]+),([-\d.]+)\)/);
    const type = g.getAttribute("data-type");
    const id = g.getAttribute("data-id");
    const div = g.querySelector("div");
    const text = div ? div.innerText : "";
    return { 
      id,
      type, 
      text,
      x: parseFloat(match[1]),
      y: parseFloat(match[2])
    };
  });
  
  const name = document.getElementById("diagram-name").value.trim() || "Sin nombre";
  
  db.get(currentDiagramId, function(err, doc) {
    if (err) {
      if (err.status === 404) {
        const newDoc = {
          _id: currentDiagramId,
          name: name,
          nodes: nodes,
          connections: connections,
          nodeIdCounter: nodeIdCounter,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        
        db.put(newDoc, function(err, result) {
          if (err) {
            console.error("Error al guardar:", err);
            alert("Error al guardar el diagrama");
          } else {
            alert(`"${name}" guardado correctamente en PouchDB`);
          }
        });
      } else {
        console.error("Error al obtener documento:", err);
        alert("Error al guardar el diagrama");
      }
    } else {
      // Actualizar
      doc.name = name;
      doc.nodes = nodes;
      doc.connections = connections;
      doc.nodeIdCounter = nodeIdCounter;
      doc.updatedAt = new Date().toISOString();
      
      db.put(doc, function(err, result) {
        if (err) {
          console.error("Error al actualizar:", err);
          alert("Error al guardar el diagrama");
        } else {
          alert(`"${name}" actualizado correctamente`);
        }
      });
    }
  });
});

// Cargar diagrama guardad
function loadSavedDiagram() {
  db.get(currentDiagramId, function(err, doc) {
    if (err) {
      if (err.status === 404) {
        console.log("No hay diagrama guardado previamente");
      } else {
        console.error("Error al cargar diagrama:", err);
      }
      return;
    }
    
    // Limpiar canvas
    nodesLayer.innerHTML = "";
    connections = [];
    nodeIdCounter = doc.nodeIdCounter || 0;
    
    // Cargar nombre
    if (doc.name) {
      document.getElementById("diagram-name").value = doc.name;
    }
    
    // Recrear nodos
    if (doc.nodes && Array.isArray(doc.nodes)) {
      doc.nodes.forEach(node => {
        const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        group.classList.add("node-group");
        group.setAttribute("transform", `translate(${node.x},${node.y})`);
        group.setAttribute("data-type", node.type);
        group.setAttribute("data-id", node.id);
        
        createNodeShape(group, node.type, node.text);
        nodesLayer.appendChild(group);
      });
    }
    
    // Recrear conexiones
    if (doc.connections && Array.isArray(doc.connections)) {
      connections = doc.connections;
      redrawConnections();
    }
    
    console.log(`Diagrama "${doc.name}" cargado`);
  });
}

loadSavedDiagram();

// Instrucciones
document.getElementById("toggle-instructions").addEventListener("click", function() {
  const content = document.getElementById("instructions-content");
  const button = this;
  
  content.classList.toggle("show");
  button.classList.toggle("active");
});