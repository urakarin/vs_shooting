class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        
        this.player = new Player(100, this.height / 2);
        this.options = [];
        this.initializeOptions();
        this.bullets = [];
        this.missiles = [];
        this.enemies = [];
        this.boss = null;
        this.enemyBullets = [];
        this.particles = [];
        this.obstacles = [];
        this.initializeObstacles();
        
        this.score = 0;
        this.lives = 3;
        this.gameOver = false;
        this.playerInvulnerable = true;
        this.invulnerableTimer = 60;
        this.enemySpawnTimer = 0;
        this.baseEnemySpawnDelay = 120;
        this.enemySpawnDelay = this.baseEnemySpawnDelay;
        this.obstacleSpawnTimer = 0;
        this.obstacleSpawnDelay = 300;
        this.lastBossScore = 0;
        this.bossInterval = 2000;
        
        this.keys = {};
        this.setupEventListeners();
        this.gameLoop();
    }
    
    setupEventListeners() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            if (e.code === 'KeyR' && this.gameOver) {
                this.restart();
            }
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
    }
    
    update() {
        if (this.gameOver) return;
        
        if (this.playerInvulnerable) {
            this.invulnerableTimer--;
            if (this.invulnerableTimer <= 0) {
                this.playerInvulnerable = false;
            }
        }
        
        this.player.update(this.keys, this.obstacles, this.width, this.height);
        this.updateOptions();
        
        if (this.keys['Space'] && this.player.canShoot()) {
            this.bullets.push(new Bullet(this.player.x + this.player.width, this.player.y + this.player.height / 2, 8, '#00ff00', 0));
            this.bullets.push(new Bullet(this.player.x + this.player.width, this.player.y + this.player.height / 2, 8, '#00ff00', -Math.PI / 6));
            this.options.forEach(option => {
                this.bullets.push(new Bullet(option.x + option.width, option.y + option.height / 2, 8, '#00ffff', 0));
                this.bullets.push(new Bullet(option.x + option.width, option.y + option.height / 2, 8, '#00ffff', -Math.PI / 6));
            });
            this.player.lastShot = Date.now();
        }
        
        if (this.keys['KeyX'] && this.player.canFireMissile() && (this.enemies.length > 0 || this.boss)) {
            const availableEnemies = [...this.enemies];
            
            const nearestEnemy = this.findNearestEnemy();
            if (nearestEnemy) {
                this.missiles.push(new GuidedMissile(
                    this.player.x + this.player.width, 
                    this.player.y + this.player.height / 2, 
                    nearestEnemy
                ));
                
                this.options.forEach((option, index) => {
                    const optionTarget = this.findNearestEnemyForOption(option, availableEnemies, index);
                    if (optionTarget) {
                        this.missiles.push(new GuidedMissile(
                            option.x + option.width, 
                            option.y + option.height / 2, 
                            optionTarget
                        ));
                    }
                });
                
                this.player.lastMissile = Date.now();
            }
        }
        
        this.bullets = this.bullets.filter(bullet => {
            if (!bullet) return false;
            
            bullet.update();
            
            for (let obstacle of this.obstacles) {
                if (this.collision(bullet, obstacle)) {
                    return false;
                }
            }
            
            return bullet.x < this.width && bullet.x > -bullet.width && 
                   bullet.y > -bullet.height && bullet.y < this.height + bullet.height;
        });
        
        this.missiles = this.missiles.filter(missile => {
            if (!missile) return false;
            
            try {
                missile.update();
            } catch (error) {
                console.error('Missile update error:', error);
                return false;
            }
            
            for (let obstacle of this.obstacles) {
                if (this.collision(missile, obstacle)) {
                    return false;
                }
            }
            
            return missile.x < this.width && missile.x > -missile.width && 
                   missile.y > -missile.height && missile.y < this.height + missile.height;
        });
        
        this.enemyBullets = this.enemyBullets.filter(bullet => {
            if (!bullet) return false;
            
            bullet.update();
            
            for (let obstacle of this.obstacles) {
                if (this.collision(bullet, obstacle)) {
                    return false;
                }
            }
            
            if (bullet.x < -100 || bullet.x > this.width + 100 || 
                bullet.y < -100 || bullet.y > this.height + 100) {
                return false;
            }
            return true;
        });
        
        this.spawnEnemies();
        this.checkBossSpawn();
        
        if (this.boss) {
            this.boss.update(this.obstacles);
            
            if (this.boss.x < -this.boss.width) {
                console.log('Boss moved off screen - removing');
                this.boss = null;
            } else if (this.boss.canShoot() && Math.random() < 0.3) {
                for (let i = 0; i < 5; i++) {
                    this.enemyBullets.push(new DonutBullet(
                        this.boss.x, 
                        this.boss.y + this.boss.height / 2 + (i - 2) * 15, 
                        this.player.x + this.player.width / 2, 
                        this.player.y + this.player.height / 2
                    ));
                }
                this.boss.lastShot = Date.now();
            }
        }
        
        this.enemies = this.enemies.filter(enemy => {
            if (!enemy) return false;
            
            enemy.update(this.obstacles);
            
            if (enemy.canShoot() && Math.random() < 0.06) {
                for (let i = 0; i < 3; i++) {
                    this.enemyBullets.push(new DonutBullet(
                        enemy.x, 
                        enemy.y + enemy.height / 2, 
                        this.player.x + this.player.width / 2, 
                        this.player.y + this.player.height / 2
                    ));
                }
                enemy.lastShot = Date.now();
            }
            return enemy.x > -enemy.width;
        });
        
        this.particles = this.particles.filter(particle => {
            if (!particle) return false;
            particle.update();
            return particle.life > 0;
        });
        
        this.obstacles.forEach(obstacle => obstacle.update());
        this.obstacles = this.obstacles.filter(obstacle => obstacle.x > -obstacle.width);
        this.spawnObstacles();
        
        this.checkCollisions();
        this.updateDifficulty();
        this.debugCheck();
        this.updateUI();
    }
    
    findNearestEnemy() {
        let nearest = null;
        let minDistance = Infinity;
        
        if (this.boss) {
            const dx = this.boss.x - this.player.x;
            const dy = this.boss.y - this.player.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            nearest = this.boss;
            minDistance = distance;
        }
        
        for (let enemy of this.enemies) {
            const dx = enemy.x - this.player.x;
            const dy = enemy.y - this.player.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < minDistance) {
                minDistance = distance;
                nearest = enemy;
            }
        }
        
        return nearest;
    }
    
    findNearestEnemyForOption(option, availableEnemies, optionIndex) {
        let nearest = null;
        let minDistance = Infinity;
        
        if (this.boss) {
            const dx = this.boss.x - option.x;
            const dy = this.boss.y - option.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            nearest = this.boss;
            minDistance = distance;
        }
        
        for (let enemy of availableEnemies) {
            const dx = enemy.x - option.x;
            const dy = enemy.y - option.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < minDistance) {
                minDistance = distance;
                nearest = enemy;
            }
        }
        
        return nearest;
    }
    
    updateDifficulty() {
        const difficultyLevel = Math.floor(this.score / 500);
        this.enemySpawnDelay = Math.max(30, this.baseEnemySpawnDelay - difficultyLevel * 10);
        
        this.enemies.forEach(enemy => {
            if (!enemy.difficultyAdjusted) {
                enemy.speed *= (1 + difficultyLevel * 0.1);
                enemy.shootDelay *= Math.max(0.3, 1 - difficultyLevel * 0.1);
                enemy.difficultyAdjusted = true;
            }
        });
    }
    
    checkBossSpawn() {
        if (!this.boss && this.score - this.lastBossScore >= this.bossInterval) {
            this.boss = new Boss(this.width, this.height / 2);
            this.lastBossScore = this.score;
        }
    }
    
    spawnEnemies() {
        if (this.boss) return;
        
        this.enemySpawnTimer++;
        if (this.enemySpawnTimer >= this.enemySpawnDelay) {
            this.enemies.push(new Enemy(this.width, Math.random() * (this.height - 40) + 20));
            this.enemySpawnTimer = 0;
        }
    }
    
    checkCollisions() {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            for (let j = this.enemies.length - 1; j >= 0; j--) {
                if (this.collision(this.bullets[i], this.enemies[j])) {
                    this.createExplosion(this.enemies[j].x, this.enemies[j].y);
                    this.bullets.splice(i, 1);
                    
                    if (this.enemies[j].takeDamage()) {
                        this.enemies.splice(j, 1);
                        this.score += 50;
                    } else {
                        this.score += 5;
                    }
                    break;
                }
            }
        }
        
        for (let i = this.missiles.length - 1; i >= 0; i--) {
            for (let j = this.enemies.length - 1; j >= 0; j--) {
                if (this.collision(this.missiles[i], this.enemies[j])) {
                    this.createExplosion(this.enemies[j].x, this.enemies[j].y);
                    this.missiles.splice(i, 1);
                    
                    if (this.enemies[j].takeDamage()) {
                        this.enemies.splice(j, 1);
                        this.score += 100;
                    } else {
                        this.score += 20;
                    }
                    break;
                }
            }
        }
        
        if (this.boss) {
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                if (this.collision(this.bullets[i], this.boss)) {
                    this.createExplosion(this.boss.x, this.boss.y);
                    this.bullets.splice(i, 1);
                    
                    if (this.boss.takeDamage()) {
                        this.score += 500;
                        this.clearBossTargets();
                        this.boss = null;
                    } else {
                        this.score += 10;
                    }
                    break;
                }
            }
            
            for (let i = this.missiles.length - 1; i >= 0; i--) {
                if (this.collision(this.missiles[i], this.boss)) {
                    this.createExplosion(this.boss.x, this.boss.y);
                    this.missiles.splice(i, 1);
                    
                    if (this.boss.takeDamage()) {
                        this.score += 500;
                        this.clearBossTargets();
                        this.boss = null;
                    } else {
                        this.score += 25;
                    }
                    break;
                }
            }
        }
        
        for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
            if (!this.playerInvulnerable && this.collision(this.enemyBullets[i], this.player)) {
                console.log('Hit by enemy bullet');
                this.createExplosion(this.player.x, this.player.y);
                this.enemyBullets.splice(i, 1);
                this.lives--;
                this.playerInvulnerable = true;
                this.invulnerableTimer = 180;
                console.log(`Lives remaining: ${this.lives}`);
                if (this.lives <= 0) {
                    this.gameOver = true;
                }
                break;
            }
        }
        
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            if (!this.playerInvulnerable && this.collision(this.enemies[i], this.player)) {
                console.log('Hit by enemy');
                this.createExplosion(this.player.x, this.player.y);
                this.enemies.splice(i, 1);
                this.lives--;
                this.playerInvulnerable = true;
                this.invulnerableTimer = 180;
                console.log(`Lives remaining: ${this.lives}`);
                if (this.lives <= 0) {
                    this.gameOver = true;
                }
                break;
            }
        }
        
        if (this.boss && !this.playerInvulnerable && this.collision(this.boss, this.player)) {
            console.log('Hit by boss');
            this.createExplosion(this.player.x, this.player.y);
            this.lives--;
            this.playerInvulnerable = true;
            this.invulnerableTimer = 120;
            console.log(`Lives remaining: ${this.lives}`);
            if (this.lives <= 0) {
                this.gameOver = true;
            }
        }
    }
    
    collision(obj1, obj2) {
        if (!obj1 || !obj2 || !obj1.constructor || !obj2.constructor) {
            return false;
        }
        
        if (obj1.constructor.name === 'DonutBullet') {
            const centerX1 = obj1.x + obj1.width / 2;
            const centerY1 = obj1.y + obj1.height / 2;
            const centerX2 = obj2.x + obj2.width / 2;
            const centerY2 = obj2.y + obj2.height / 2;
            const distance = Math.sqrt((centerX1 - centerX2) ** 2 + (centerY1 - centerY2) ** 2);
            const collisionDistance = obj1.radius - obj1.innerRadius + Math.min(obj2.width, obj2.height) / 2;
            return distance < collisionDistance;
        } else if (obj2.constructor.name === 'DonutBullet') {
            return this.collision(obj2, obj1);
        }
        
        return obj1.x < obj2.x + obj2.width &&
               obj1.x + obj1.width > obj2.x &&
               obj1.y < obj2.y + obj2.height &&
               obj1.y + obj1.height > obj2.y;
    }
    
    createExplosion(x, y) {
        for (let i = 0; i < 10; i++) {
            this.particles.push(new Particle(x, y));
        }
    }
    
    render() {
        this.ctx.fillStyle = '#001122';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        this.drawStars();
        
        this.obstacles.forEach(obstacle => obstacle.render(this.ctx));
        
        this.player.render(this.ctx, this.playerInvulnerable);
        this.options.forEach(option => option.render(this.ctx));
        
        this.bullets.forEach(bullet => bullet.render(this.ctx));
        this.missiles.forEach(missile => missile.render(this.ctx));
        this.enemyBullets.forEach(bullet => bullet.render(this.ctx));
        this.enemies.forEach(enemy => enemy.render(this.ctx));
        if (this.boss) {
            this.boss.render(this.ctx);
        }
        this.particles.forEach(particle => particle.render(this.ctx));
        
        if (this.gameOver) {
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            
            this.ctx.fillStyle = '#ff0000';
            this.ctx.font = '48px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('ゲームオーバー', this.width / 2, this.height / 2 - 50);
            
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = '24px Arial';
            this.ctx.fillText(`最終スコア: ${this.score}`, this.width / 2, this.height / 2);
            this.ctx.fillText('Rキーでリスタート', this.width / 2, this.height / 2 + 50);
        }
    }
    
    drawStars() {
        this.ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 50; i++) {
            const x = (i * 7 + Date.now() * 0.01) % this.width;
            const y = (i * 13) % this.height;
            this.ctx.fillRect(x, y, 1, 1);
        }
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('lives').textContent = this.lives;
    }
    
    restart() {
        this.player = new Player(100, this.height / 2);
        this.options = [];
        this.initializeOptions();
        this.bullets = [];
        this.missiles = [];
        this.enemies = [];
        this.boss = null;
        this.enemyBullets = [];
        this.particles = [];
        this.obstacles = [];
        this.initializeObstacles();
        this.score = 0;
        this.lives = 3;
        this.gameOver = false;
        this.playerInvulnerable = false;
        this.invulnerableTimer = 0;
        this.enemySpawnTimer = 0;
        this.baseEnemySpawnDelay = 120;
        this.enemySpawnDelay = this.baseEnemySpawnDelay;
        this.obstacleSpawnTimer = 0;
        this.obstacleSpawnDelay = 300;
        this.lastBossScore = 0;
    }
    
    initializeOptions() {
        for (let i = 0; i < 4; i++) {
            this.options.push(new Option(this.player.x - (i + 1) * 30, this.player.y, i));
        }
    }
    
    updateOptions() {
        this.player.updateTrail();
        
        this.options.forEach((option, index) => {
            const delay = (index + 1) * 8;
            if (this.player.trail.length > delay) {
                const targetPos = this.player.trail[this.player.trail.length - delay];
                option.x = targetPos.x;
                option.y = targetPos.y;
            }
        });
    }
    
    initializeObstacles() {
        this.obstacles.push(new Obstacle(300, 150, 60, 100));
        this.obstacles.push(new Obstacle(500, 350, 80, 120));
        this.obstacles.push(new Obstacle(650, 100, 50, 80));
        this.obstacles.push(new Obstacle(400, 450, 70, 90));
    }
    
    spawnObstacles() {
        this.obstacleSpawnTimer++;
        if (this.obstacleSpawnTimer >= this.obstacleSpawnDelay) {
            const width = 40 + Math.random() * 60;
            const height = 60 + Math.random() * 80;
            const y = Math.random() * (this.height - height);
            this.obstacles.push(new Obstacle(this.width, y, width, height));
            this.obstacleSpawnTimer = 0;
        }
    }
    
    debugCheck() {
        if (this.frameCount % 300 === 0) {
            console.log(`Debug: Enemies: ${this.enemies.length}, Bullets: ${this.enemyBullets.length}, Boss: ${this.boss ? 'exists' : 'none'}, Lives: ${this.lives}`);
        }
        this.frameCount = (this.frameCount || 0) + 1;
    }
    
    clearBossTargets() {
        this.missiles.forEach(missile => {
            if (missile.target === this.boss) {
                missile.target = null;
            }
        });
        this.enemyBullets = [];
        console.log('Boss defeated - cleared all enemy bullets');
    }
    
    gameLoop() {
        try {
            this.update();
            this.render();
        } catch (error) {
            console.error('Game loop error:', error);
            this.gameOver = true;
        }
        requestAnimationFrame(() => this.gameLoop());
    }
}

class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 20;
        this.speed = 5;
        this.lastShot = 0;
        this.shootDelay = 150;
        this.lastMissile = 0;
        this.missileDelay = 1000;
        this.trail = [];
        this.maxTrailLength = 50;
        this.prevX = x;
        this.prevY = y;
        this.isMoving = false;
    }
    
    update(keys, obstacles, gameWidth, gameHeight) {
        this.prevX = this.x;
        this.prevY = this.y;
        
        let newX = this.x;
        let newY = this.y;
        
        if (keys['ArrowUp'] && this.y > 0) {
            newY -= this.speed;
        }
        if (keys['ArrowDown'] && this.y < gameHeight - this.height) {
            newY += this.speed;
        }
        if (keys['ArrowLeft'] && this.x > 0) {
            newX -= this.speed;
        }
        if (keys['ArrowRight'] && this.x < gameWidth - this.width) {
            newX += this.speed;
        }
        
        let canMove = true;
        for (let obstacle of obstacles) {
            if (newX < obstacle.x + obstacle.width &&
                newX + this.width > obstacle.x &&
                newY < obstacle.y + obstacle.height &&
                newY + this.height > obstacle.y) {
                canMove = false;
                break;
            }
        }
        
        if (canMove) {
            this.x = newX;
            this.y = newY;
        }
        
        this.isMoving = (this.x !== this.prevX || this.y !== this.prevY);
    }
    
    updateTrail() {
        if (this.isMoving) {
            this.trail.push({ x: this.x, y: this.y });
            if (this.trail.length > this.maxTrailLength) {
                this.trail.shift();
            }
        }
    }
    
    canShoot() {
        return Date.now() - this.lastShot > this.shootDelay;
    }
    
    canFireMissile() {
        return Date.now() - this.lastMissile > this.missileDelay;
    }
    
    render(ctx, invulnerable = false) {
        if (invulnerable && Math.floor(Date.now() / 100) % 2) {
            ctx.globalAlpha = 0.5;
        }
        
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x + this.width - 10, this.y + 5, 15, 3);
        ctx.fillRect(this.x + this.width - 10, this.y + 12, 15, 3);
        
        ctx.globalAlpha = 1.0;
    }
}

class Enemy {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 30;
        this.height = 20;
        this.speed = (2 + Math.random() * 2) * 0.6;
        this.lastShot = 0;
        this.shootDelay = 1000 + Math.random() * 2000;
        this.hp = 5;
        this.maxHp = 5;
        this.avoidanceDirection = 0;
        this.avoidanceTimer = 0;
        this.difficultyAdjusted = false;
    }
    
    update(obstacles) {
        if (this.avoidanceTimer > 0) {
            this.avoidanceTimer--;
            this.y += this.avoidanceDirection * 2;
            if (this.y < 0) this.y = 0;
            if (this.y > 580) this.y = 580;
        }
        
        let willCollide = false;
        for (let obstacle of obstacles) {
            if (this.x - this.speed < obstacle.x + obstacle.width &&
                this.x + this.width > obstacle.x &&
                this.y < obstacle.y + obstacle.height &&
                this.y + this.height > obstacle.y) {
                willCollide = true;
                
                if (this.avoidanceTimer <= 0) {
                    this.avoidanceDirection = (obstacle.y + obstacle.height / 2 > this.y + this.height / 2) ? -1 : 1;
                    this.avoidanceTimer = 30;
                }
                break;
            }
        }
        
        if (!willCollide) {
            this.x -= this.speed;
        }
    }
    
    canShoot() {
        return Date.now() - this.lastShot > this.shootDelay;
    }
    
    takeDamage() {
        this.hp--;
        return this.hp <= 0;
    }
    
    render(ctx) {
        const healthRatio = this.hp / this.maxHp;
        const green = Math.floor(255 * healthRatio);
        
        ctx.fillStyle = `rgb(255, ${green}, ${green})`;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x - 5, this.y + 5, 10, 3);
        ctx.fillRect(this.x - 5, this.y + 12, 10, 3);
        
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(this.x, this.y - 8, this.width, 3);
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(this.x, this.y - 8, this.width * healthRatio, 3);
    }
}

class Bullet {
    constructor(x, y, speed, color, angle = 0) {
        this.x = x;
        this.y = y;
        this.width = 8;
        this.height = 3;
        this.speed = speed;
        this.color = color;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
    }
    
    render(ctx) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

class Particle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 10;
        this.vy = (Math.random() - 0.5) * 10;
        this.life = 30;
        this.maxLife = 30;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.98;
        this.vy *= 0.98;
        this.life--;
    }
    
    render(ctx) {
        const alpha = this.life / this.maxLife;
        ctx.fillStyle = `rgba(255, 255, 0, ${alpha})`;
        ctx.fillRect(this.x, this.y, 3, 3);
    }
}

class Option {
    constructor(x, y, id) {
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 15;
        this.id = id;
    }
    
    render(ctx) {
        ctx.fillStyle = '#ffff00';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#ff8800';
        ctx.fillRect(this.x + 2, this.y + 2, this.width - 4, this.height - 4);
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x + this.width - 8, this.y + 3, 10, 2);
        ctx.fillRect(this.x + this.width - 8, this.y + 10, 10, 2);
    }
}

class DonutBullet {
    constructor(x, y, targetX, targetY) {
        this.x = x;
        this.y = y;
        this.width = 60;
        this.height = 60;
        this.radius = 30;
        this.innerRadius = 20;
        
        const dx = targetX - x;
        const dy = targetY - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const speed = 2;
        
        this.vx = (dx / distance) * speed;
        this.vy = (dy / distance) * speed;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
    }
    
    render(ctx) {
        const centerX = this.x + this.width / 2;
        const centerY = this.y + this.height / 2;
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#44ccff';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, this.radius - 2, 0, Math.PI * 2);
        ctx.fillStyle = '#00aaff';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, this.innerRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#001122';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#aaeeff';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

class Obstacle {
    constructor(x, y, width, height) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.speed = 1;
    }
    
    update() {
        this.x -= this.speed;
    }
    
    render(ctx) {
        ctx.fillStyle = '#666666';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#888888';
        ctx.fillRect(this.x + 2, this.y + 2, this.width - 4, this.height - 4);
        
        ctx.strokeStyle = '#444444';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.x, this.y, this.width, this.height);
    }
}

class GuidedMissile {
    constructor(x, y, target) {
        this.x = x;
        this.y = y;
        this.width = 16;
        this.height = 8;
        this.target = target;
        this.speed = 4;
        this.turnRate = 0.08;
        this.vx = this.speed;
        this.vy = 0;
    }
    
    update() {
        if (this.target && this.target.hp !== undefined && this.target.hp > 0) {
            const dx = this.target.x + this.target.width / 2 - this.x;
            const dy = this.target.y + this.target.height / 2 - this.y;
            const targetAngle = Math.atan2(dy, dx);
            const currentAngle = Math.atan2(this.vy, this.vx);
            
            let angleDiff = targetAngle - currentAngle;
            if (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
            if (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
            
            const adjustAngle = currentAngle + Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), this.turnRate);
            
            this.vx = Math.cos(adjustAngle) * this.speed;
            this.vy = Math.sin(adjustAngle) * this.speed;
        } else {
            this.target = null;
        }
        
        this.x += this.vx;
        this.y += this.vy;
    }
    
    render(ctx) {
        ctx.fillStyle = '#ffaa00';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#ff4400';
        ctx.fillRect(this.x + 2, this.y + 1, this.width - 4, this.height - 2);
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x + this.width - 6, this.y + 2, 8, 2);
        ctx.fillRect(this.x + this.width - 6, this.y + 4, 8, 2);
        
        const angle = Math.atan2(this.vy, this.vx);
        const tailX = this.x - Math.cos(angle) * 8;
        const tailY = this.y + this.height / 2 - Math.sin(angle) * 8;
        
        ctx.fillStyle = '#ff8800';
        ctx.fillRect(tailX, tailY - 2, 6, 4);
    }
}

class Boss {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 120;
        this.height = 80;
        this.speed = 1;
        this.hp = 50;
        this.maxHp = 50;
        this.lastShot = 0;
        this.shootDelay = 500;
        this.moveTimer = 0;
        this.moveDirection = 1;
        this.attackPattern = 0;
        this.attackTimer = 0;
    }
    
    update(obstacles) {
        this.moveTimer++;
        
        if (this.moveTimer % 120 === 0) {
            this.moveDirection *= -1;
        }
        
        this.y += this.moveDirection * 2;
        if (this.y <= 0 || this.y >= 520) {
            this.moveDirection *= -1;
        }
        
        this.x = Math.max(600, this.x - this.speed);
    }
    
    takeDamage() {
        if (this.hp <= 0) return true;
        this.hp--;
        console.log(`Boss HP: ${this.hp}`);
        if (this.hp <= 0) {
            console.log('Boss defeated!');
            return true;
        }
        return false;
    }
    
    canShoot() {
        return Date.now() - this.lastShot > this.shootDelay;
    }
    
    render(ctx) {
        const healthRatio = this.hp / this.maxHp;
        
        ctx.fillStyle = '#cc0000';
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#ff4444';
        ctx.fillRect(this.x + 10, this.y + 10, this.width - 20, this.height - 20);
        
        ctx.fillStyle = '#ff8888';
        ctx.fillRect(this.x + 20, this.y + 20, this.width - 40, this.height - 40);
        
        ctx.fillStyle = '#ffcccc';
        ctx.fillRect(this.x + 30, this.y + 30, this.width - 60, this.height - 60);
        
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(this.x, this.y - 15, this.width, 8);
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(this.x, this.y - 15, this.width * healthRatio, 8);
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('BOSS', this.x + this.width / 2, this.y - 20);
    }
}

const game = new Game();