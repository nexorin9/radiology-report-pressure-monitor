/**
 * CLI 交互工具主入口
 * 支持数据文件导入、基线配置、气压计算、报告生成、风险清单导出的完整流程
 */

import { Command } from 'commander';
import { pressureCommand } from './commands/pressure';
import { baselineCommand } from './commands/baseline';
import { reportCommand } from './commands/report';
import * as fs from 'fs';
import * as path from 'path';

// 读取 package.json 获取版本
const packageJsonPath = path.join(__dirname, '..', '..', 'package.json');
let version = '1.0.0';
try {
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
  version = pkg.version || version;
} catch {
  // 使用默认版本
}

const program = new Command();

program
  .name('radiology-pressure')
  .description('影像报告周转气压预警系统 CLI 工具')
  .version(version);

// 注册子命令
program.addCommand(pressureCommand);
program.addCommand(baselineCommand);
program.addCommand(reportCommand);

// 交互式菜单（无参数时显示）
program.action(() => {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║         影像报告周转气压预警系统 - CLI 交互工具                 ║
╠══════════════════════════════════════════════════════════════╣
║  可用命令：                                                    ║
║  pressure   - 计算气压指数（分析检查数据）                      ║
║  baseline   - 管理检查类型基线配置                             ║
║  report     - 生成 HTML 仪表盘或 CSV 风险清单                  ║
╠══════════════════════════════════════════════════════════════╣
║  使用示例：                                                    ║
║  $ radiology-pressure pressure -i data/sample-data.csv       ║
║  $ radiology-pressure baseline --list                          ║
║  $ radiology-pressure report --html -i data/sample-data.csv   ║
╠══════════════════════════════════════════════════════════════╣
║  查看帮助：                                                    ║
║  $ radiology-pressure <command> --help                         ║
╚══════════════════════════════════════════════════════════════╝
  `);

  // 显示交互式提示
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const questions = [
    { name: 'action', prompt: '请选择操作 [1-气压计算, 2-基线管理, 3-报告生成, q-退出]: ', options: ['1', '2', '3', 'q'] }
  ];

  let questionIndex = 0;

  const askQuestion = () => {
    if (questionIndex >= questions.length) {
      rl.close();
      return;
    }

    const q = questions[questionIndex];
    rl.question(q.prompt, (answer: string) => {
      const trimmedAnswer = answer.trim().toLowerCase();

      if (trimmedAnswer === 'q' || trimmedAnswer === 'quit' || trimmedAnswer === 'exit') {
        console.log('感谢使用，再见！');
        rl.close();
        return;
      }

      if (q.options && !q.options.includes(trimmedAnswer)) {
        console.log(`无效选项，请重新选择。有效选项: ${q.options.join(', ')}`);
        askQuestion();
        return;
      }

      questionIndex++;
      askQuestion();
    });
  };

  askQuestion();
});

// 解析命令行参数
program.parse(process.argv);
