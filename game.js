class ArrowGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.gameArea = document.getElementById('gameArea');
        
        this.score = 0;
        this.level = 1;
        this.targetScore = 100;
        this.arrows = [];
        this.selectedArrow = null;
        this.isDragging = false;
        this.dragStart = null;
        this.dragSpeed = 5;
        this.zoomLevel = 1;
        
        this.tools = {
            eraser: 3,
            wand: 2,
            hint: 5
        };
        this.activeTool = null;
        
        this.settings = {
            music: true,
            sound: true
        };
        
        this.audioContext = null;
        this.isPlaying = false;
        this.highlightedArrow = null;
        
        this.init();
    }
    
    init() {
        this.setupCanvas();
        this.setupEventListeners();
        this.generateArrows();
        this.gameLoop();
        this.initAudio();
    }
    
    setupCanvas() {
        const resize = () => {
            const rect = this.gameArea.getBoundingClientRect();
            this.canvas.width = rect.width * this.zoomLevel;
            this.canvas.height = rect.height * this.zoomLevel;
            this.canvas.style.width = rect.width + 'px';
            this.canvas.style.height = rect.height + 'px';
            this.cellSize = Math.min(this.canvas.width, this.canvas.height) / 8;
            this.gridOffsetX = (this.canvas.width - this.cellSize * 6) / 2;
            this.gridOffsetY = (this.canvas.height - this.cellSize * 6) / 2;
        };
        resize();
        window.addEventListener('resize', resize);
    }
    
    setupEventListeners() {
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        
        this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false });
        this.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e), { passive: false });
        this.canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e));
        
        document.getElementById('eraserTool').addEventListener('click', () => this.selectTool('eraser'));
        document.getElementById('wandTool').addEventListener('click', () => this.selectTool('wand'));
        document.getElementById('hintTool').addEventListener('click', () => this.useHint());
        
        document.getElementById('zoomIn').addEventListener('click', () => this.zoom(0.1));
        document.getElementById('zoomOut').addEventListener('click', () => this.zoom(-0.1));
        
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettings());
        document.getElementById('closeSettings').addEventListener('click', () => this.hideSettings());
        
        document.getElementById('musicToggle').addEventListener('change', (e) => {
            this.settings.music = e.target.checked;
            if (this.settings.music) {
                this.playBackgroundMusic();
            } else {
                this.stopBackgroundMusic();
            }
        });
        
        document.getElementById('soundToggle').addEventListener('change', (e) => {
            this.settings.sound = e.target.checked;
        });
        
        document.getElementById('dragSpeed').addEventListener('input', (e) => {
            this.dragSpeed = parseInt(e.target.value);
            document.getElementById('dragSpeedValue').textContent = this.dragSpeed;
        });
        
        document.getElementById('nextLevelBtn').addEventListener('click', () => this.nextLevel());
        document.getElementById('restartBtn').addEventListener('click', () => this.restartGame());
    }
    
    initAudio() {
        const initContext = () => {
            if (!this.audioContext) {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            }
            document.removeEventListener('click', initContext);
            document.removeEventListener('touchstart', initContext);
        };
        document.addEventListener('click', initContext);
        document.addEventListener('touchstart', initContext);
    }
    
    playSound(type) {
        if (!this.settings.sound || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        switch(type) {
            case 'select':
                oscillator.frequency.value = 440;
                gainNode.gain.value = 0.1;
                break;
            case 'match':
                oscillator.frequency.value = 880;
                gainNode.gain.value = 0.15;
                break;
            case 'tool':
                oscillator.frequency.value = 660;
                gainNode.gain.value = 0.12;
                break;
            case 'error':
                oscillator.frequency.value = 220;
                gainNode.gain.value = 0.1;
                break;
        }
        
        oscillator.start();
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.2);
        oscillator.stop(this.audioContext.currentTime + 0.2);
    }
    
    playBackgroundMusic() {
        if (!this.settings.music || !this.audioContext) return;
        this.isPlaying = true;
        this.playMusicNote();
    }
    
    playMusicNote() {
        if (!this.isPlaying || !this.settings.music) return;
        
        const notes = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25];
        const note = notes[Math.floor(Math.random() * notes.length)];
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.value = note;
        oscillator.type = 'sine';
        gainNode.gain.value = 0.03;
        
        oscillator.start();
        gainNode.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + 0.5);
        oscillator.stop(this.audioContext.currentTime + 0.5);
        
        setTimeout(() => this.playMusicNote(), 600);
    }
    
    stopBackgroundMusic() {
        this.isPlaying = false;
    }
    
    generateArrows() {
        this.arrows = [];
        const directions = ['up', 'down', 'left', 'right'];
        const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dfe6e9'];
        const neededPairs = Math.ceil(this.targetScore / 10) + 2;
        const arrowCount = Math.max(12 + this.level * 3, neededPairs * 2);
        
        for (let i = 0; i < arrowCount; i++) {
            let x, y, overlap;
            let attempts = 0;
            
            do {
                overlap = false;
                x = this.gridOffsetX + Math.random() * (this.canvas.width - 2 * this.gridOffsetX - this.cellSize);
                y = this.gridOffsetY + Math.random() * (this.canvas.height - 2 * this.gridOffsetY - this.cellSize);
                
                for (const arrow of this.arrows) {
                    const dist = Math.sqrt((x - arrow.x) ** 2 + (y - arrow.y) ** 2);
                    if (dist < this.cellSize * 0.8) {
                        overlap = true;
                        break;
                    }
                }
                attempts++;
            } while (overlap && attempts < 50);
            
            if (!overlap) {
                this.arrows.push({
                    x,
                    y,
                    direction: directions[Math.floor(Math.random() * directions.length)],
                    color: colors[Math.floor(Math.random() * colors.length)],
                    size: this.cellSize * 0.6,
                    id: Date.now() + i
                });
            }
        }
        
        this.ensureEnoughMatchablePairs(neededPairs);
    }
    
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * this.zoomLevel;
        const y = (e.clientY - rect.top) * this.zoomLevel;
        
        if (this.activeTool === 'eraser' && this.tools.eraser > 0) {
            const arrow = this.getArrowAt(x, y);
            if (arrow) {
                this.removeArrow(arrow);
                this.tools.eraser--;
                this.updateToolUI();
                this.playSound('tool');
                this.activeTool = null;
                this.updateToolSelection();
                this.checkWin();
                this.checkDeadlock();
            }
            return;
        }
        
        const arrow = this.getArrowAt(x, y);
        if (arrow) {
            this.selectedArrow = arrow;
            this.isDragging = true;
            this.dragStart = { x, y };
            this.playSound('select');
        }
    }
    
    handleMouseMove(e) {
        if (!this.isDragging || !this.selectedArrow) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * this.zoomLevel;
        const y = (e.clientY - rect.top) * this.zoomLevel;
        
        const dx = (x - this.dragStart.x) * (this.dragSpeed / 5);
        const dy = (y - this.dragStart.y) * (this.dragSpeed / 5);
        
        this.selectedArrow.x += dx;
        this.selectedArrow.y += dy;
        
        this.selectedArrow.x = Math.max(0, Math.min(this.canvas.width - this.selectedArrow.size, this.selectedArrow.x));
        this.selectedArrow.y = Math.max(0, Math.min(this.canvas.height - this.selectedArrow.size, this.selectedArrow.y));
        
        this.dragStart = { x, y };
        
        this.checkMatch(this.selectedArrow);
    }
    
    handleMouseUp(e) {
        this.isDragging = false;
        this.selectedArrow = null;
    }
    
    handleTouchStart(e) {
        e.preventDefault();
        const touch = e.touches[0];
        this.handleMouseDown({ clientX: touch.clientX, clientY: touch.clientY });
    }
    
    handleTouchMove(e) {
        e.preventDefault();
        const touch = e.touches[0];
        this.handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
    }
    
    handleTouchEnd(e) {
        this.handleMouseUp(e);
    }
    
    getArrowAt(x, y) {
        for (const arrow of this.arrows) {
            const dist = Math.sqrt((x - arrow.x - arrow.size / 2) ** 2 + (y - arrow.y - arrow.size / 2) ** 2);
            if (dist < arrow.size / 2) {
                return arrow;
            }
        }
        return null;
    }
    
    checkMatch(movedArrow) {
        for (const arrow of this.arrows) {
            if (arrow.id === movedArrow.id) continue;
            
            const dx = Math.abs(movedArrow.x + movedArrow.size / 2 - arrow.x - arrow.size / 2);
            const dy = Math.abs(movedArrow.y + movedArrow.size / 2 - arrow.y - arrow.size / 2);
            const minDist = movedArrow.size * 0.5;
            
            if (dx < minDist && dy < minDist) {
                if (this.canMatch(movedArrow, arrow)) {
                    this.removeArrow(movedArrow);
                    this.removeArrow(arrow);
                    this.score += 10;
                    this.updateUI();
                    this.playSound('match');
                    this.checkWin();
                    this.checkDeadlock();
                    break;
                }
            }
        }
    }
    
    checkDeadlock() {
        if (this.score >= this.targetScore) return;
        
        const matchable = this.findMatchableArrows();
        if (matchable.length === 0 && this.arrows.length > 0) {
            this.shuffleArrows();
        }
    }
    
    shuffleArrows() {
        this.showShuffleMessage();
        const remainingCount = this.arrows.length;
        this.arrows = [];
        
        setTimeout(() => {
            const directions = ['up', 'down', 'left', 'right'];
            const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dfe6e9'];
            
            const neededScore = this.targetScore - this.score;
            const neededPairs = Math.ceil(neededScore / 10);
            const neededArrows = Math.max(2, neededPairs * 2, remainingCount);
            
            const arrowCount = Math.max(neededArrows, 6);
            
            for (let i = 0; i < arrowCount; i++) {
                let x, y, overlap;
                let attempts = 0;
                
                do {
                    overlap = false;
                    x = this.gridOffsetX + Math.random() * (this.canvas.width - 2 * this.gridOffsetX - this.cellSize);
                    y = this.gridOffsetY + Math.random() * (this.canvas.height - 2 * this.gridOffsetY - this.cellSize);
                    
                    for (const arrow of this.arrows) {
                        const dist = Math.sqrt((x - arrow.x) ** 2 + (y - arrow.y) ** 2);
                        if (dist < this.cellSize * 0.8) {
                            overlap = true;
                            break;
                        }
                    }
                    attempts++;
                } while (overlap && attempts < 50);
                
                if (!overlap) {
                    this.arrows.push({
                        x,
                        y,
                        direction: directions[Math.floor(Math.random() * directions.length)],
                        color: colors[Math.floor(Math.random() * colors.length)],
                        size: this.cellSize * 0.6,
                        id: Date.now() + Math.random()
                    });
                }
            }
            
            this.ensureEnoughMatchablePairs(neededPairs);
            this.playSound('tool');
        }, 500);
    }
    
    ensureEnoughMatchablePairs(neededPairs) {
        const directions = ['up', 'down', 'left', 'right'];
        const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dfe6e9'];
        
        for (let pairIndex = 0; pairIndex < neededPairs; pairIndex++) {
            const arrow1Index = pairIndex * 2;
            const arrow2Index = pairIndex * 2 + 1;
            
            if (arrow2Index >= this.arrows.length) break;
            
            const color = colors[pairIndex % colors.length];
            const dirIndex = pairIndex % directions.length;
            const dir1 = directions[dirIndex];
            const dir2 = this.getOppositeDirection(dir1);
            
            this.arrows[arrow1Index].color = color;
            this.arrows[arrow1Index].direction = dir1;
            this.arrows[arrow2Index].color = color;
            this.arrows[arrow2Index].direction = dir2;
        }
    }
    
    getOppositeDirection(dir) {
        const opposites = {
            up: 'down',
            down: 'up',
            left: 'right',
            right: 'left'
        };
        return opposites[dir];
    }
    
    showShuffleMessage() {
        const message = document.createElement('div');
        message.textContent = '🔄 重新洗牌中...';
        message.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(102, 126, 234, 0.95);
            color: white;
            padding: 20px 40px;
            border-radius: 15px;
            font-size: 18px;
            font-weight: bold;
            z-index: 100;
            animation: fadeInOut 1.5s ease-in-out;
        `;
        document.body.appendChild(message);
        
        setTimeout(() => {
            document.body.removeChild(message);
        }, 1500);
    }
    
    canMatch(arrow1, arrow2) {
        if (arrow1.color !== arrow2.color) return false;
        return this.isOppositeDirection(arrow1.direction, arrow2.direction);
    }
    
    isOppositeDirection(dir1, dir2) {
        const opposites = {
            up: 'down',
            down: 'up',
            left: 'right',
            right: 'left'
        };
        return opposites[dir1] === dir2;
    }
    
    removeArrow(arrow) {
        const index = this.arrows.findIndex(a => a.id === arrow.id);
        if (index !== -1) {
            this.arrows.splice(index, 1);
        }
    }
    
    selectTool(tool) {
        if (this.tools[tool] <= 0) {
            this.playSound('error');
            return;
        }
        
        if (tool === 'wand') {
            this.useWand();
            return;
        }
        
        this.activeTool = this.activeTool === tool ? null : tool;
        this.updateToolSelection();
        this.playSound('select');
    }
    
    useWand() {
        if (this.tools.wand <= 0) {
            this.playSound('error');
            return;
        }
        
        let removed = 0;
        
        for (let i = 0; i < 3 && this.arrows.length > 0; i++) {
            const randomIndex = Math.floor(Math.random() * this.arrows.length);
            this.removeArrow(this.arrows[randomIndex]);
            this.score += 5;
            removed++;
        }
        
        if (removed > 0) {
            this.tools.wand--;
            this.updateToolUI();
            this.updateUI();
            this.playSound('tool');
            this.checkWin();
            this.checkDeadlock();
        }
    }
    
    useHint() {
        if (this.tools.hint <= 0) {
            this.playSound('error');
            return;
        }
        
        const matchable = this.findMatchableArrows();
        if (matchable.length >= 2) {
            this.highlightedArrow = matchable[0];
            setTimeout(() => {
                this.highlightedArrow = null;
            }, 2000);
            
            this.tools.hint--;
            this.updateToolUI();
            this.playSound('tool');
        } else {
            this.playSound('error');
        }
    }
    
    findMatchableArrows() {
        const matchable = [];
        for (let i = 0; i < this.arrows.length; i++) {
            for (let j = i + 1; j < this.arrows.length; j++) {
                if (this.canMatch(this.arrows[i], this.arrows[j])) {
                    if (!matchable.includes(this.arrows[i])) {
                        matchable.push(this.arrows[i]);
                    }
                    if (!matchable.includes(this.arrows[j])) {
                        matchable.push(this.arrows[j]);
                    }
                }
            }
        }
        return matchable;
    }
    
    updateToolSelection() {
        document.querySelectorAll('.tool-item').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.tool === this.activeTool) {
                item.classList.add('active');
            }
        });
    }
    
    updateToolUI() {
        document.getElementById('eraserCount').textContent = this.tools.eraser;
        document.getElementById('wandCount').textContent = this.tools.wand;
        document.getElementById('hintCount').textContent = this.tools.hint;
    }
    
    zoom(delta) {
        this.zoomLevel = Math.max(0.5, Math.min(2, this.zoomLevel + delta));
        document.getElementById('zoomLevel').textContent = Math.round(this.zoomLevel * 100) + '%';
        this.setupCanvas();
    }
    
    showSettings() {
        document.getElementById('settingsModal').classList.add('show');
    }
    
    hideSettings() {
        document.getElementById('settingsModal').classList.remove('show');
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('level').textContent = this.level;
        document.getElementById('target').textContent = this.targetScore;
    }
    
    checkWin() {
        if (this.score >= this.targetScore) {
            document.getElementById('levelScore').textContent = this.score;
            document.getElementById('levelCompleteModal').classList.add('show');
            this.playSound('match');
        }
    }
    
    nextLevel() {
        document.getElementById('levelCompleteModal').classList.remove('show');
        this.level++;
        this.targetScore = 100 + (this.level - 1) * 50;
        this.tools.eraser = Math.min(5, 3 + Math.floor(this.level / 2));
        this.tools.wand = Math.min(4, 2 + Math.floor(this.level / 3));
        this.tools.hint = Math.min(7, 5 + Math.floor(this.level / 2));
        this.updateToolUI();
        this.generateArrows();
        this.updateUI();
    }
    
    restartGame() {
        document.getElementById('gameOverModal').classList.remove('show');
        this.score = 0;
        this.level = 1;
        this.targetScore = 100;
        this.tools = { eraser: 3, wand: 2, hint: 5 };
        this.updateToolUI();
        this.generateArrows();
        this.updateUI();
    }
    
    drawArrow(arrow) {
        const ctx = this.ctx;
        const x = arrow.x + arrow.size / 2;
        const y = arrow.y + arrow.size / 2;
        const size = arrow.size;
        
        ctx.save();
        ctx.translate(x, y);
        
        const rotations = {
            up: -Math.PI / 2,
            down: Math.PI / 2,
            left: Math.PI,
            right: 0
        };
        ctx.rotate(rotations[arrow.direction]);
        
        if (this.highlightedArrow && this.highlightedArrow.id === arrow.id) {
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 20;
        }
        
        ctx.fillStyle = arrow.color;
        ctx.beginPath();
        ctx.moveTo(size * 0.4, 0);
        ctx.lineTo(-size * 0.2, -size * 0.3);
        ctx.lineTo(-size * 0.2, -size * 0.1);
        ctx.lineTo(-size * 0.4, -size * 0.1);
        ctx.lineTo(-size * 0.4, size * 0.1);
        ctx.lineTo(-size * 0.2, size * 0.1);
        ctx.lineTo(-size * 0.2, size * 0.3);
        ctx.closePath();
        ctx.fill();
        
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.restore();
    }
    
    gameLoop() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.strokeStyle = 'rgba(102, 126, 234, 0.1)';
        this.ctx.lineWidth = 1;
        for (let i = 0; i <= 6; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.gridOffsetX + i * this.cellSize, this.gridOffsetY);
            this.ctx.lineTo(this.gridOffsetX + i * this.cellSize, this.gridOffsetY + 6 * this.cellSize);
            this.ctx.stroke();
            
            this.ctx.beginPath();
            this.ctx.moveTo(this.gridOffsetX, this.gridOffsetY + i * this.cellSize);
            this.ctx.lineTo(this.gridOffsetX + 6 * this.cellSize, this.gridOffsetY + i * this.cellSize);
            this.ctx.stroke();
        }
        
        for (const arrow of this.arrows) {
            this.drawArrow(arrow);
        }
        
        requestAnimationFrame(() => this.gameLoop());
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new ArrowGame();
});