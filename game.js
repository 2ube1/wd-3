// ============================================================
//  Звёздный Собиратель — платформер на Phaser 3
// ============================================================

// ----- Уровни -----------------------------------------------
const LEVELS = [
    {
        // Уровень 1 — простой
        platforms: [
            { x: 400, y: 568, scaleX: 2 },   // земля
            { x: 600, y: 400 },
            { x: 50,  y: 250 },
            { x: 750, y: 220 },
        ],
        starsCount: 12,
        bombsOnCollect: 1,
    },
    {
        // Уровень 2 — сложнее
        platforms: [
            { x: 400, y: 568, scaleX: 2 },
            { x: 200, y: 440 },
            { x: 650, y: 360 },
            { x: 100, y: 280 },
            { x: 550, y: 190 },
            { x: 750, y: 90 },
        ],
        starsCount: 14,
        bombsOnCollect: 2,
    },
    {
        // Уровень 3 — ещё сложнее
        platforms: [
            { x: 400, y: 568, scaleX: 2 },
            { x: 150, y: 440 },
            { x: 650, y: 320 },
            { x: 300, y: 200 },
            { x: 700, y: 90 },
        ],
        starsCount: 16,
        bombsOnCollect: 3,
    },
];

// ----- Глобальное состояние ----------------------------------
let currentLevel = 0;
let score = 0;
let health = 3;
const MAX_HEALTH = 3;
let gameStarted = false;
let isPaused = false;

// ----- HTML-элементы -----------------------------------------
const scoreDisplay  = document.getElementById('score-display');
const levelDisplay  = document.getElementById('level-display');
const healthBarInner = document.getElementById('health-bar-inner');
const btnStart   = document.getElementById('btn-start');
const btnPause   = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');

function updateHUD() {
    scoreDisplay.textContent = score;
    levelDisplay.textContent = currentLevel + 1;
    healthBarInner.style.width = ((health / MAX_HEALTH) * 100) + '%';
}

// ============================================================
//  Сцена игры
// ============================================================
class GameScene extends Phaser.Scene {
    constructor() {
        super('GameScene');
    }

    preload() {
        this.load.image('sky', 'assets/sky.png');
        this.load.image('ground', 'assets/platform.png');
        this.load.image('star', 'assets/star.png');
        this.load.image('bomb', 'assets/bomb.png');
        this.load.spritesheet('dude', 'assets/dude.png', {
            frameWidth: 32,
            frameHeight: 48,
        });
    }

    create() {
        // Фон
        this.add.image(400, 300, 'sky');

        // Группы
        this.platforms = this.physics.add.staticGroup();
        this.stars = this.physics.add.group();
        this.bombs = this.physics.add.group();

        // Строим уровень
        this.buildLevel(LEVELS[currentLevel]);

        // Игрок
        this.player = this.physics.add.sprite(100, 450, 'dude');
        this.player.setBounce(0);
        this.player.setCollideWorldBounds(true);

        // Анимации
        if (!this.anims.exists('left')) {
            this.anims.create({
                key: 'left',
                frames: this.anims.generateFrameNumbers('dude', { start: 0, end: 3 }),
                frameRate: 10,
                repeat: -1,
            });
            this.anims.create({
                key: 'turn',
                frames: [{ key: 'dude', frame: 4 }],
                frameRate: 20,
            });
            this.anims.create({
                key: 'right',
                frames: this.anims.generateFrameNumbers('dude', { start: 5, end: 8 }),
                frameRate: 10,
                repeat: -1,
            });
        }

        // Коллизии
        this.physics.add.collider(this.player, this.platforms);
        this.physics.add.collider(this.stars, this.platforms);
        this.physics.add.collider(this.bombs, this.platforms);

        this.physics.add.overlap(this.player, this.stars, this.collectStar, null, this);
        this.physics.add.overlap(this.player, this.bombs, this.hitBomb, null, this);

        // Управление
        this.cursors = this.input.keyboard.createCursorKeys();
        this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
        this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);

        this.gameOver = false;
        this.invincible = false;

        // Оверлей-текст (для сообщений)
        this.messageText = this.add.text(400, 250, '', {
            fontSize: '40px',
            fontFamily: 'Arial',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 6,
            align: 'center',
        }).setOrigin(0.5).setDepth(10).setVisible(false);

        this.subText = this.add.text(400, 310, '', {
            fontSize: '20px',
            fontFamily: 'Arial',
            color: '#ffdd57',
            stroke: '#000000',
            strokeThickness: 4,
            align: 'center',
        }).setOrigin(0.5).setDepth(10).setVisible(false);

        updateHUD();
    }

    buildLevel(levelData) {
        this.platforms.clear(true, true);
        this.stars.clear(true, true);
        this.bombs.clear(true, true);

        // Платформы
        for (const p of levelData.platforms) {
            const plat = this.platforms.create(p.x, p.y, 'ground');
            if (p.scaleX) {
                plat.setScale(p.scaleX).refreshBody();
            }
        }

        // Звёзды
        const count = levelData.starsCount || 12;
        const spacing = 760 / count;
        for (let i = 0; i < count; i++) {
            const star = this.stars.create(20 + i * spacing, 0, 'star');
            star.setBounceY(0);
        }
    }

    collectStar(_player, star) {
        star.disableBody(true, true);
        score += 10;
        updateHUD();

        // Все звёзды собраны?
        if (this.stars.countActive(true) === 0) {
            this.nextLevel();
        } else {
            // Каждые 3 собранные звезды — новая бомба
            const level = LEVELS[currentLevel];
            const collected = (level.starsCount || 12) - this.stars.countActive(true);
            if (collected % 3 === 0) {
                this.spawnBomb();
            }
        }
    }

    spawnBomb() {
        const x = Phaser.Math.Between(50, 750);
        const bomb = this.bombs.create(x, 16, 'bomb');
        bomb.setBounce(1);
        bomb.setCollideWorldBounds(true);
        bomb.setVelocity(Phaser.Math.Between(-200, 200), 20);
    }

    hitBomb(_player, _bomb) {
        if (this.invincible) return;

        health--;
        updateHUD();

        // Мигание полоски здоровья
        healthBarInner.style.background = '#fff';
        setTimeout(() => {
            healthBarInner.style.background =
                'linear-gradient(90deg, #e94560, #ff6b6b)';
        }, 150);

        if (health <= 0) {
            this.physics.pause();
            this.player.setTint(0xff0000);
            this.player.anims.play('turn');
            this.gameOver = true;
            this.showMessage('Игра окончена!', 'Нажмите «Рестарт»');
            btnPause.disabled = true;
        } else {
            // Кратковременная неуязвимость
            this.invincible = true;
            this.player.setTint(0xff8888);
            this.time.delayedCall(1500, () => {
                this.invincible = false;
                this.player.clearTint();
            });
        }
    }

    nextLevel() {
        currentLevel++;
        if (currentLevel >= LEVELS.length) {
            // Победа!
            this.physics.pause();
            this.showMessage('Победа!', 'Все уровни пройдены! Очки: ' + score);
            this.gameOver = true;
            btnPause.disabled = true;
            return;
        }

        // Показываем сообщение и строим новый уровень
        this.showMessage('Уровень ' + (currentLevel + 1), '');
        this.time.delayedCall(1200, () => {
            this.hideMessage();
            this.buildLevel(LEVELS[currentLevel]);
            this.player.setPosition(100, 450);
            this.player.setVelocity(0, 0);
            updateHUD();
        });
    }

    showMessage(main, sub) {
        this.messageText.setText(main).setVisible(true);
        this.subText.setText(sub).setVisible(true);
    }

    hideMessage() {
        this.messageText.setVisible(false);
        this.subText.setVisible(false);
    }

    update() {
        if (this.gameOver) return;

        const left  = this.cursors.left.isDown  || this.keyA.isDown;
        const right = this.cursors.right.isDown || this.keyD.isDown;
        const jump  = this.cursors.up.isDown    || this.keyW.isDown ||
                      this.cursors.space.isDown;

        if (left) {
            this.player.setVelocityX(-160);
            this.player.anims.play('left', true);
        } else if (right) {
            this.player.setVelocityX(160);
            this.player.anims.play('right', true);
        } else {
            this.player.setVelocityX(0);
            this.player.anims.play('turn', true);
        }

        if (jump && this.player.body.touching.down) {
            this.player.setVelocityY(-400);
        }
    }
}

// ============================================================
//  Конфигурация Phaser
// ============================================================
const config = {
    type: Phaser.CANVAS,
    width: 800,
    height: 600,
    parent: 'game-container',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 350 },
            debug: false,
        },
    },
    scene: [],
};

const game = new Phaser.Game(config);
game.scene.add('GameScene', GameScene, false);

// ---- Кнопки -------------------------------------------------
btnStart.addEventListener('click', () => {
    if (!gameStarted) {
        game.scene.start('GameScene');
        gameStarted = true;
        btnStart.disabled = true;
        btnPause.disabled = false;
        btnRestart.disabled = false;
    }
});

btnPause.addEventListener('click', () => {
    if (!gameStarted) return;
    isPaused = !isPaused;
    if (isPaused) {
        game.scene.pause('GameScene');
        btnPause.textContent = 'Продолжить';
    } else {
        game.scene.resume('GameScene');
        btnPause.textContent = 'Пауза';
    }
});

btnRestart.addEventListener('click', () => {
    currentLevel = 0;
    score = 0;
    health = MAX_HEALTH;
    isPaused = false;
    gameStarted = true;
    btnPause.textContent = 'Пауза';
    btnPause.disabled = false;
    btnStart.disabled = true;
    updateHUD();
    game.scene.stop('GameScene');
    game.scene.start('GameScene');
});
